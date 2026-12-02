// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {SafeERC20} from "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";
import {EIP712} from "@openzeppelin/contracts/utils/cryptography/EIP712.sol";
import {ECDSA} from "@openzeppelin/contracts/utils/cryptography/ECDSA.sol";
import {Ownable2Step, Ownable} from "@openzeppelin/contracts/access/Ownable2Step.sol";
import {ReentrancyGuard} from "@openzeppelin/contracts/utils/ReentrancyGuard.sol";
import {AfterkickToken} from "./AfterkickToken.sol";

interface IWHYPE is IERC20 {
    function deposit() external payable;
    function withdraw(uint256) external;
}

interface IUniswapV3Factory {
    function createPool(address tokenA, address tokenB, uint24 fee) external returns (address pool);
}

interface IUniswapV3Pool {
    function initialize(uint160 sqrtPriceX96) external;
    function swap(address recipient, bool zeroForOne, int256 amountSpecified, uint160 sqrtPriceLimitX96, bytes calldata data)
        external returns (int256 amount0, int256 amount1);
}

interface INonfungiblePositionManager {
    struct MintParams {
        address token0; address token1; uint24 fee; int24 tickLower; int24 tickUpper;
        uint256 amount0Desired; uint256 amount1Desired; uint256 amount0Min; uint256 amount1Min;
        address recipient; uint256 deadline;
    }
    struct CollectParams { uint256 tokenId; address recipient; uint128 amount0Max; uint128 amount1Max; }
    function mint(MintParams calldata params) external payable returns (uint256 tokenId, uint128 liquidity, uint256 amount0, uint256 amount1);
    function collect(CollectParams calldata params) external payable returns (uint256 amount0, uint256 amount1);
}

/// @title AfterkickLauncher
/// @notice Launches Afterkick coins on Elysium. One transaction creates the coin, opens a 1% Uniswap v3 pool against WHYPE
/// with the entire supply as one-sided liquidity, and (optionally) makes the creator's first buy before anyone else can.
///
/// The liquidity position is held by this contract forever: there is no function that removes liquidity or moves the
/// position NFT. Anyone can call collect() to pay out the pool's trading fees:
///   - the HYPE side: PROTOCOL_SHARE_BPS to the treasury, the rest to the coin's fee wallet (the wallet that trades the
///     coin's lineup on Hyperliquid);
///   - the coin side: all of it to the coin's fee wallet, which drops it to traders.
///
/// Launches need a signature from the Afterkick server, which checks the lineup against Hyperliquid's live markets and
/// assigns the coin's fee wallet (each fee wallet can belong to one coin only). The treasury is fixed at deployment. The
/// owner can change only the launch fee, the signer, the starting price and the first-buy cap, which apply to future
/// launches. The owner has no power over launched coins, their pools or their fees. If paying the treasury ever fails,
/// its share is kept for it here (payTreasury()), so a coin's own fees are never blocked.
contract AfterkickLauncher is EIP712, Ownable2Step, ReentrancyGuard {
    using SafeERC20 for IERC20;

    uint24 public constant POOL_FEE = 10_000;            // 1%
    int24 public constant TICK_SPACING = 200;
    int24 public constant MAX_TICK = 887_200;            // the largest multiple of 200 inside Uniswap's range
    uint256 public immutable PROTOCOL_SHARE_BPS;         // the treasury's share of the HYPE-side fees, in basis points

    IUniswapV3Factory public immutable factory;
    INonfungiblePositionManager public immutable positions;
    IWHYPE public immutable whype;

    address public signer;
    address public immutable treasury;
    uint256 public treasuryOwed;                         // treasury payments that failed, kept for payTreasury()
    uint256 public launchFee;                            // in wei of HYPE
    uint256 public maxFirstBuy;                          // in wei of HYPE
    /// @notice The starting tick for a coin that sorts before WHYPE (price = WHYPE per coin). Mirrored for the other order.
    int24 public startTick;

    struct Coin { address pool; uint256 positionId; address feeWallet; address creator; uint64 launchedAt; }
    mapping(address => Coin) public coins;
    address[] public allCoins;
    mapping(bytes32 => bool) public usedSalt;
    mapping(address => bool) public feeWalletUsed;

    bytes32 private constant LAUNCH_TYPEHASH = keccak256(
        "Launch(address creator,address feeWallet,string name,string symbol,string lineup,string meta,bytes32 salt,uint256 deadline)"
    );
    address private swapPool;                            // set only during the first buy, checked by the swap callback

    event Launched(address indexed token, address indexed creator, address indexed feeWallet, address pool, uint256 positionId,
        string name, string symbol, string lineup, string meta, uint256 firstBuyHype, uint256 firstBuyTokens);
    event Collected(address indexed token, uint256 hypeToCoin, uint256 hypeToTreasury, uint256 tokensToCoin);
    event Dropped(address indexed token, uint256 wallets, uint256 each);
    event Config(address signer, uint256 launchFee, uint256 maxFirstBuy, int24 startTick);

    error BadSignature();
    error Expired();
    error SaltUsed();
    error WrongPayment();
    error FirstBuyTooLarge();
    error BadConfig();
    error UnknownCoin();
    error NotPool();
    error TransferFailed();
    error FeeWalletUsed();

    constructor(
        address owner_, address factory_, address positions_, address whype_, address signer_, address treasury_,
        uint256 launchFee_, uint256 maxFirstBuy_, int24 startTick_, uint256 protocolShareBps_
    ) EIP712("AfterkickLauncher", "1") Ownable(owner_) {
        if (protocolShareBps_ > 3000 || factory_ == address(0) || positions_ == address(0) || whype_ == address(0) || treasury_ == address(0)) revert BadConfig();
        treasury = treasury_;
        factory = IUniswapV3Factory(factory_);
        positions = INonfungiblePositionManager(positions_);
        whype = IWHYPE(whype_);
        PROTOCOL_SHARE_BPS = protocolShareBps_;
        _setConfig(signer_, launchFee_, maxFirstBuy_, startTick_);
    }

    // ------------------------------------------------------------------ launch

    struct LaunchParams {
        address feeWallet; string name; string symbol; string lineup; string meta; bytes32 salt; uint256 deadline;
    }

    function launchDigest(address creator, LaunchParams calldata p) public view returns (bytes32) {
        return _hashTypedDataV4(keccak256(abi.encode(
            LAUNCH_TYPEHASH, creator, p.feeWallet, keccak256(bytes(p.name)), keccak256(bytes(p.symbol)),
            keccak256(bytes(p.lineup)), keccak256(bytes(p.meta)), p.salt, p.deadline
        )));
    }

    /// @notice The address a launch will create, before it happens.
    function predictToken(LaunchParams calldata p) external view returns (address) {
        bytes32 h = keccak256(abi.encodePacked(type(AfterkickToken).creationCode, abi.encode(p.name, p.symbol, p.lineup, p.meta)));
        return address(uint160(uint256(keccak256(abi.encodePacked(bytes1(0xff), address(this), p.salt, h)))));
    }

    /// @notice Launch a coin. msg.value = launchFee + the first buy (0 for none).
    function launch(LaunchParams calldata p, bytes calldata signature) external payable nonReentrant returns (address token) {
        if (block.timestamp > p.deadline) revert Expired();
        if (usedSalt[p.salt]) revert SaltUsed();
        if (ECDSA.recover(launchDigest(msg.sender, p), signature) != signer) revert BadSignature();
        if (msg.value < launchFee) revert WrongPayment();
        uint256 firstBuy = msg.value - launchFee;
        if (firstBuy > maxFirstBuy) revert FirstBuyTooLarge();
        if (p.feeWallet == address(0) || feeWalletUsed[p.feeWallet]) revert FeeWalletUsed();
        usedSalt[p.salt] = true;
        feeWalletUsed[p.feeWallet] = true;

        token = address(new AfterkickToken{salt: p.salt}(p.name, p.symbol, p.lineup, p.meta));
        bool tokenIsZero = token < address(whype);
        (address t0, address t1) = tokenIsZero ? (token, address(whype)) : (address(whype), token);
        address pool = factory.createPool(t0, t1, POOL_FEE);
        int24 tick = tokenIsZero ? startTick : -startTick;
        IUniswapV3Pool(pool).initialize(_sqrtPriceAtTick(tick));

        uint256 supply = IERC20(token).balanceOf(address(this));
        IERC20(token).forceApprove(address(positions), supply);
        (uint256 positionId,,,) = positions.mint(INonfungiblePositionManager.MintParams({
            token0: t0, token1: t1, fee: POOL_FEE,
            tickLower: tokenIsZero ? tick : -MAX_TICK, tickUpper: tokenIsZero ? MAX_TICK : tick,
            amount0Desired: tokenIsZero ? supply : 0, amount1Desired: tokenIsZero ? 0 : supply,
            amount0Min: 0, amount1Min: 0, recipient: address(this), deadline: block.timestamp
        }));
        coins[token] = Coin(pool, positionId, p.feeWallet, msg.sender, uint64(block.timestamp));
        allCoins.push(token);

        if (launchFee > 0) _payTreasury(launchFee);

        uint256 bought;
        if (firstBuy > 0) bought = _firstBuy(pool, tokenIsZero, firstBuy);
        // whatever the mint could not place (rounding dust) goes to the coin's fee wallet with the drops
        uint256 dust = IERC20(token).balanceOf(address(this));
        if (dust > 0) IERC20(token).safeTransfer(p.feeWallet, dust);

        emit Launched(token, msg.sender, p.feeWallet, pool, positionId, p.name, p.symbol, p.lineup, p.meta, firstBuy, bought);
    }

    function _firstBuy(address pool, bool tokenIsZero, uint256 amount) private returns (uint256 bought) {
        whype.deposit{value: amount}();
        swapPool = pool;
        // buying the coin: pay WHYPE. Coin is token0 -> WHYPE (token1) in, zeroForOne = false.
        (int256 a0, int256 a1) = IUniswapV3Pool(pool).swap(
            msg.sender, !tokenIsZero, int256(amount),
            tokenIsZero ? 1461446703485210103287273052203988822378723970341 : 4295128740, // MAX_SQRT_RATIO - 1 / MIN_SQRT_RATIO + 1
            ""
        );
        swapPool = address(0);
        bought = uint256(-(tokenIsZero ? a0 : a1));
        uint256 left = whype.balanceOf(address(this));
        if (left > 0) { whype.withdraw(left); _sendHype(msg.sender, left); }

    }

    /// @dev Uniswap v3 swap callback: pays the pool for the first buy.
    function uniswapV3SwapCallback(int256 amount0Delta, int256 amount1Delta, bytes calldata) external {
        if (msg.sender != swapPool || swapPool == address(0)) revert NotPool();
        uint256 owed = uint256(amount0Delta > 0 ? amount0Delta : amount1Delta);
        IERC20(address(whype)).safeTransfer(msg.sender, owed);
    }

    // ------------------------------------------------------------------ fees

    /// @notice Pay out a coin's trading fees. Anyone can call it.
    function collect(address token) public nonReentrant returns (uint256 toCoin, uint256 toTreasury, uint256 tokens) {
        Coin memory c = coins[token];
        if (c.pool == address(0)) revert UnknownCoin();
        positions.collect(INonfungiblePositionManager.CollectParams(c.positionId, address(this), type(uint128).max, type(uint128).max));
        uint256 w = whype.balanceOf(address(this));
        if (w > 0) {
            whype.withdraw(w);
            toTreasury = w * PROTOCOL_SHARE_BPS / 10_000;
            toCoin = w - toTreasury;
            if (toTreasury > 0) _payTreasury(toTreasury);
            if (toCoin > 0) _sendHype(c.feeWallet, toCoin);
        }
        tokens = IERC20(token).balanceOf(address(this));
        if (tokens > 0) IERC20(token).safeTransfer(c.feeWallet, tokens);
        emit Collected(token, toCoin, toTreasury, tokens);
    }

    /// @notice A drop: the coin's fee wallet sends an equal slice of the coin to each wallet. Only the fee wallet can drop
    /// its own coin, so every Dropped event on this contract is a real Afterkick drop. The fee wallet approves this
    /// contract first; the contract moves only from msg.sender.
    function drop(address token, address[] calldata to, uint256 each) external nonReentrant {
        if (coins[token].feeWallet != msg.sender) revert UnknownCoin();
        for (uint256 i = 0; i < to.length; i++) IERC20(token).safeTransferFrom(msg.sender, to[i], each);
        emit Dropped(token, to.length, each);
    }

    function coinCount() external view returns (uint256) { return allCoins.length; }

    // ------------------------------------------------------------------ owner: settings for future launches only

    function setConfig(address signer_, uint256 launchFee_, uint256 maxFirstBuy_, int24 startTick_) external onlyOwner {
        _setConfig(signer_, launchFee_, maxFirstBuy_, startTick_);
    }

    function _setConfig(address signer_, uint256 launchFee_, uint256 maxFirstBuy_, int24 startTick_) private {
        if (signer_ == address(0) || startTick_ % TICK_SPACING != 0 || startTick_ <= -MAX_TICK || startTick_ >= MAX_TICK) revert BadConfig();
        signer = signer_; launchFee = launchFee_; maxFirstBuy = maxFirstBuy_; startTick = startTick_;
        emit Config(signer_, launchFee_, maxFirstBuy_, startTick_);
    }

    /// @notice Sends the treasury whatever earlier payments could not deliver. Anyone can call it.
    function payTreasury() external nonReentrant {
        uint256 a = treasuryOwed; treasuryOwed = 0;
        if (a > 0) _sendHype(treasury, a);
    }

    function _payTreasury(uint256 amount) private {
        (bool ok,) = treasury.call{value: amount, gas: 50_000}("");
        if (!ok) treasuryOwed += amount;
    }

    // ------------------------------------------------------------------ internals

    receive() external payable {
        if (msg.sender != address(whype)) revert WrongPayment();
    }

    function onERC721Received(address, address, uint256, bytes calldata) external pure returns (bytes4) {
        return this.onERC721Received.selector;
    }

    function _sendHype(address to, uint256 amount) private {
        (bool ok,) = to.call{value: amount}("");
        if (!ok) revert TransferFailed();
    }

    /// @dev Uniswap v3 TickMath.getSqrtRatioAtTick (GPL-2.0 original, reimplemented for ^0.8 with unchecked math).
    function _sqrtPriceAtTick(int24 tick) internal pure returns (uint160 sqrtPriceX96) {
        unchecked {
            uint256 absTick = tick < 0 ? uint256(-int256(tick)) : uint256(int256(tick));
            require(absTick <= 887272, "T");
            uint256 ratio = absTick & 0x1 != 0 ? 0xfffcb933bd6fad37aa2d162d1a594001 : 0x100000000000000000000000000000000;
            if (absTick & 0x2 != 0) ratio = (ratio * 0xfff97272373d413259a46990580e213a) >> 128;
            if (absTick & 0x4 != 0) ratio = (ratio * 0xfff2e50f5f656932ef12357cf3c7fdcc) >> 128;
            if (absTick & 0x8 != 0) ratio = (ratio * 0xffe5caca7e10e4e61c3624eaa0941cd0) >> 128;
            if (absTick & 0x10 != 0) ratio = (ratio * 0xffcb9843d60f6159c9db58835c926644) >> 128;
            if (absTick & 0x20 != 0) ratio = (ratio * 0xff973b41fa98c081472e6896dfb254c0) >> 128;
            if (absTick & 0x40 != 0) ratio = (ratio * 0xff2ea16466c96a3843ec78b326b52861) >> 128;
            if (absTick & 0x80 != 0) ratio = (ratio * 0xfe5dee046a99a2a811c461f1969c3053) >> 128;
            if (absTick & 0x100 != 0) ratio = (ratio * 0xfcbe86c7900a88aedcffc83b479aa3a4) >> 128;
            if (absTick & 0x200 != 0) ratio = (ratio * 0xf987a7253ac413176f2b074cf7815e54) >> 128;
            if (absTick & 0x400 != 0) ratio = (ratio * 0xf3392b0822b70005940c7a398e4b70f3) >> 128;
            if (absTick & 0x800 != 0) ratio = (ratio * 0xe7159475a2c29b7443b29c7fa6e889d9) >> 128;
            if (absTick & 0x1000 != 0) ratio = (ratio * 0xd097f3bdfd2022b8845ad8f792aa5825) >> 128;
            if (absTick & 0x2000 != 0) ratio = (ratio * 0xa9f746462d870fdf8a65dc1f90e061e5) >> 128;
            if (absTick & 0x4000 != 0) ratio = (ratio * 0x70d869a156d2a1b890bb3df62baf32f7) >> 128;
            if (absTick & 0x8000 != 0) ratio = (ratio * 0x31be135f97d08fd981231505542fcfa6) >> 128;
            if (absTick & 0x10000 != 0) ratio = (ratio * 0x9aa508b5b7a84e1c677de54f3e99bc9) >> 128;
            if (absTick & 0x20000 != 0) ratio = (ratio * 0x5d6af8dedb81196699c329225ee604) >> 128;
            if (absTick & 0x40000 != 0) ratio = (ratio * 0x2216e584f5fa1ea926041bedfe98) >> 128;
            if (absTick & 0x80000 != 0) ratio = (ratio * 0x48a170391f7dc42444e8fa2) >> 128;
            if (tick > 0) ratio = type(uint256).max / ratio;
            sqrtPriceX96 = uint160((ratio >> 32) + (ratio % (1 << 32) == 0 ? 0 : 1));
        }
    }
}
