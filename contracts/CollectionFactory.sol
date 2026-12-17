// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {ArtistCollection} from "./ArtistCollection.sol";
import {RoyaltySplitter} from "./RoyaltySplitter.sol";

/// @title CollectionFactory
/// @notice Permissionless, ownerless factory that deploys one
///         {ArtistCollection} + one {RoyaltySplitter} per artist, atomically.
/// @dev Why a factory, and why it cannot become a control point:
///      - The artist is always `msg.sender`. Nobody — including whoever
///        deployed this factory (e.g. Naiam) — can create a collection
///        "for" an artist, mint in it, or set its terms. The artist
///        deploys their own collection from their own wallet and chooses
///        every parameter, including the platform recipient address and
///        the royalty percentage.
///      - This contract has no owner, admin key, pause switch, fee, or
///        upgrade path. Its only state is an append-only registry used
///        for discovery; entries can never be edited or removed.
///      - The factory is a convenience, not a gatekeeper: an artist can
///        equally deploy {RoyaltySplitter} + {ArtistCollection} directly,
///        or use a different factory, and get identical guarantees.
contract CollectionFactory {
    /// @notice Append-only registry: artist => their collections.
    mapping(address => address[]) private _collectionsOf;
    /// @notice Append-only registry of every collection created here.
    address[] private _allCollections;

    event CollectionCreated(
        address indexed artist,
        address indexed collection,
        address indexed splitter,
        address platform,
        uint96 royaltyBps,
        uint256 artistWeight,
        uint256 platformWeight
    );

    /// @notice Deploy your own collection + royalty splitter.
    /// @dev The caller becomes the collection's artist and only minter.
    /// @param name_ Collection name.
    /// @param symbol_ Collection symbol.
    /// @param platformRecipient Platform royalty payee (chosen by artist).
    /// @param artistWeight Artist weight in the royalty split (6 for Vanguardiart).
    /// @param platformWeight Platform weight in the split (1 for Vanguardiart; 0 = none).
    /// @param royaltyBps Total royalty in bps of sale price (700 = 7% for
    ///        Vanguardiart, split 6:1 => 6% artist + 1% platform).
    ///        Deployment parameter; capped by {ArtistCollection}.
    /// @param contractURI_ Collection-level metadata URI.
    /// @return collection The new ArtistCollection address.
    /// @return splitter The new RoyaltySplitter address.
    function deployCollection(
        string calldata name_,
        string calldata symbol_,
        address platformRecipient,
        uint256 artistWeight,
        uint256 platformWeight,
        uint96 royaltyBps,
        string calldata contractURI_
    ) external returns (address collection, address splitter) {
        RoyaltySplitter splitterContract = new RoyaltySplitter(
            msg.sender,
            platformRecipient,
            artistWeight,
            platformWeight
        );
        ArtistCollection collectionContract = new ArtistCollection(
            name_,
            symbol_,
            msg.sender,
            address(splitterContract),
            royaltyBps,
            contractURI_
        );

        collection = address(collectionContract);
        splitter = address(splitterContract);
        _collectionsOf[msg.sender].push(collection);
        _allCollections.push(collection);

        emit CollectionCreated(
            msg.sender,
            collection,
            splitter,
            platformRecipient,
            royaltyBps,
            artistWeight,
            platformWeight
        );
    }

    /// @notice All collections created by `artist_` through this factory.
    function collectionsOf(address artist_) external view returns (address[] memory) {
        return _collectionsOf[artist_];
    }

    /// @notice Total collections created through this factory.
    function totalCollections() external view returns (uint256) {
        return _allCollections.length;
    }

    /// @notice Collection at registry index `index` (creation order).
    function collectionAt(uint256 index) external view returns (address) {
        return _allCollections[index];
    }
}
