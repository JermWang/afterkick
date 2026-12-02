// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {ERC20} from "@openzeppelin/contracts/token/ERC20/ERC20.sol";

/// @title AfterkickToken
/// @notice A fixed-supply coin. The whole supply is minted once, to the launcher, which puts all of it into a Uniswap v3
/// pool in the same transaction. No owner, no mint function, no tax, no pause, no blacklist.
/// The lineup (the Hyperliquid perps this coin's fees trade, in order) and the coin's metadata are written here at
/// launch and can never change.
contract AfterkickToken is ERC20 {
    uint256 public constant SUPPLY = 1_000_000_000 ether;

    /// @notice The launcher that created this coin and holds its liquidity position.
    address public immutable launcher;
    /// @notice The lineup, e.g. "BTC:long:5,HYPE:long:3". Each link: Hyperliquid perp, side, leverage.
    string public lineup;
    /// @notice JSON metadata: image URL and hash, description, links.
    string public meta;

    constructor(string memory name_, string memory symbol_, string memory lineup_, string memory meta_) ERC20(name_, symbol_) {
        launcher = msg.sender;
        lineup = lineup_;
        meta = meta_;
        _mint(msg.sender, SUPPLY);
    }
}
