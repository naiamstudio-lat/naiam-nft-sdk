// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {SafeERC20} from "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";
import {ReentrancyGuard} from "@openzeppelin/contracts/utils/ReentrancyGuard.sol";

/// @title RoyaltySplitter
/// @notice Immutable, non-custodial splitter for marketplace creator earnings
///         (ERC-2981 royalties) between one artist and one platform recipient.
/// @dev Design guarantees:
///      - Every parameter is set once in the constructor and stored as
///        `immutable`. There is no owner, admin key, pause switch, upgrade
///        path, or setter of any kind.
///      - Funds can only ever leave to the two immutable payees, in the
///        immutable weight ratio. Anyone may trigger a release, but the
///        caller can never redirect funds to themselves or anyone else.
///      - Pull pattern: royalties accumulate in this contract until a
///        release is triggered, so a payee that cannot receive native
///        currency can never block the other payee or a marketplace sale.
///      - Rounding: the platform entitlement is floored
///        (`total * platformWeight / totalWeight`) and the artist receives
///        the remainder, so the two entitlements always sum to the total
///        received and no wei is ever stranded by integer division.
///      - ERC-20 support assumes standard, non-fee-on-transfer,
///        non-rebasing tokens (the usual marketplace settlement assets).
contract RoyaltySplitter is ReentrancyGuard {
    using SafeERC20 for IERC20;

    /// @notice The artist payee. Immutable.
    address public immutable artist;
    /// @notice The platform payee. Immutable.
    address public immutable platform;
    /// @notice Artist weight in the split (6 in Vanguardiart's 6:1 split). Immutable.
    uint256 public immutable artistWeight;
    /// @notice Platform weight in the split (1 in Vanguardiart's 6:1 split). May be
    ///         zero, in which case the artist receives 100%. Immutable.
    uint256 public immutable platformWeight;
    /// @notice artistWeight + platformWeight. Immutable.
    uint256 public immutable totalWeight;

    /// @notice Total native currency ever received by this contract.
    uint256 public totalReceivedNative;
    /// @notice Native currency already released, per payee.
    mapping(address => uint256) public releasedNative;
    /// @notice ERC-20 already released, per token, per payee.
    mapping(address => mapping(address => uint256)) public releasedERC20;

    event NativeReceived(address indexed from, uint256 amount);
    event NativeReleased(address indexed payee, uint256 amount);
    event ERC20Released(address indexed token, address indexed payee, uint256 amount);

    error ZeroAddress();
    error PayeesMustDiffer();
    error InvalidWeights();
    error NotAPayee(address account);
    error NothingToRelease();
    error NativeTransferFailed();

    constructor(
        address artist_,
        address platform_,
        uint256 artistWeight_,
        uint256 platformWeight_
    ) {
        if (artist_ == address(0) || platform_ == address(0)) revert ZeroAddress();
        if (artist_ == platform_) revert PayeesMustDiffer();
        if (artistWeight_ == 0) revert InvalidWeights();

        artist = artist_;
        platform = platform_;
        artistWeight = artistWeight_;
        platformWeight = platformWeight_;
        totalWeight = artistWeight_ + platformWeight_;
    }

    /// @notice Accept native-currency royalties from marketplaces.
    receive() external payable {
        totalReceivedNative += msg.value;
        emit NativeReceived(msg.sender, msg.value);
    }

    /// @notice Entitlement of `payee` out of `total`, with the rounding
    ///         remainder assigned to the artist.
    function _entitlement(uint256 total, address payee) internal view returns (uint256) {
        uint256 platformEntitlement = (total * platformWeight) / totalWeight;
        if (payee == platform) return platformEntitlement;
        if (payee == artist) return total - platformEntitlement;
        revert NotAPayee(payee);
    }

    /// @notice Native currency currently releasable to `payee`.
    function releasableNative(address payee) public view returns (uint256) {
        return _entitlement(totalReceivedNative, payee) - releasedNative[payee];
    }

    /// @notice Release `payee`'s accumulated native currency to `payee`.
    /// @dev Permissionless to call; funds only ever go to the payee.
    function releaseNative(address payable payee) external nonReentrant {
        uint256 amount = releasableNative(payee);
        if (amount == 0) revert NothingToRelease();
        releasedNative[payee] += amount;
        (bool ok, ) = payee.call{value: amount}("");
        if (!ok) revert NativeTransferFailed();
        emit NativeReleased(payee, amount);
    }

    /// @notice ERC-20 `token` currently releasable to `payee`.
    /// @dev Total received is derived as balance + already released, so no
    ///      deposit hook is needed; marketplaces simply transfer to this
    ///      contract.
    function releasableERC20(IERC20 token, address payee) public view returns (uint256) {
        uint256 total = token.balanceOf(address(this))
            + releasedERC20[address(token)][artist]
            + releasedERC20[address(token)][platform];
        return _entitlement(total, payee) - releasedERC20[address(token)][payee];
    }

    /// @notice Release `payee`'s accumulated `token` balance to `payee`.
    /// @dev Permissionless to call; funds only ever go to the payee.
    function releaseERC20(IERC20 token, address payee) external nonReentrant {
        if (address(token) == address(0)) revert ZeroAddress();
        uint256 amount = releasableERC20(token, payee);
        if (amount == 0) revert NothingToRelease();
        releasedERC20[address(token)][payee] += amount;
        token.safeTransfer(payee, amount);
        emit ERC20Released(address(token), payee, amount);
    }
}
