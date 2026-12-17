// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {ERC721} from "@openzeppelin/contracts/token/ERC721/ERC721.sol";
import {ERC2981} from "@openzeppelin/contracts/token/common/ERC2981.sol";

/// @title ArtistCollection
/// @notice One ERC-721 collection per artist (one Vanguardiart room), with
///         ERC-2981 creator earnings pointing at an immutable
///         {RoyaltySplitter}.
/// @dev Design guarantees:
///      - Only the immutable `artist` address can mint, and only into this
///        collection. There is no owner role, admin key, pause switch,
///        upgrade path, burn function, or setter of any kind, so neither
///        the platform (Naiam/Vanguardiart) nor anyone else can mint,
///        move tokens, change the royalty, or change the splitter after
///        deployment.
///      - The royalty percentage is a deployment parameter
///        (`royaltyBps`, basis points of the sale price), capped at
///        {MAX_ROYALTY_BPS}. Vanguardiart's configuration is a
///        7% total creator earning (700 bps) paid to the splitter, which
///        splits it 6:1 between artist and platform (i.e. 6% + 1% of the
///        sale price). The percentage remains a deployment parameter,
///        not a rule baked into this contract.
///      - Each token carries a verifiable artwork record: a hash of the
///        artwork, a hash + version of the legal terms it was minted
///        under, and whether the token represents a physical-work
///        certificate or a digital license. The record is written once
///        at mint and can never be edited.
///      - ERC-2981 is a signalling standard: it tells marketplaces what
///        royalty to pay, but cannot force a marketplace (or a private
///        transfer) to pay it. See README "Honest limits".
contract ArtistCollection is ERC721, ERC2981 {
    /// @notice What a token represents, recorded on-chain at mint.
    enum ArtworkModel {
        /// @notice Certificate tied to a physical artwork.
        PhysicalCertificate,
        /// @notice License over a digital artwork, per the legal terms.
        DigitalLicense
    }

    /// @notice Verifiable per-token record, written once at mint.
    struct ArtworkRecord {
        /// @notice Hash of the artwork (e.g. SHA-256 of the master file,
        ///         or of the canonical documentation of a physical piece).
        bytes32 artworkHash;
        /// @notice Hash of the exact legal-terms document for this token.
        bytes32 legalTermsHash;
        /// @notice Human-readable legal-terms version, e.g. "v1.0".
        string legalVersion;
        /// @notice Physical certificate vs. digital license.
        ArtworkModel model;
        /// @notice Block timestamp at mint.
        uint64 mintedAt;
    }

    /// @notice Hard cap on the royalty percentage: 20% of the sale price.
    uint96 public constant MAX_ROYALTY_BPS = 2000;

    /// @notice The only address that can mint. Immutable.
    address public immutable artist;
    /// @notice Royalty recipient (the immutable splitter). Immutable.
    address public immutable royaltySplitter;
    /// @notice Royalty in basis points of the sale price. Immutable.
    uint96 public immutable royaltyBps;

    string private _contractURI;
    uint256 private _nextTokenId = 1;
    mapping(uint256 => string) private _tokenURIs;
    mapping(uint256 => ArtworkRecord) private _records;

    event ArtworkMinted(
        uint256 indexed tokenId,
        address indexed to,
        bytes32 artworkHash,
        bytes32 legalTermsHash,
        string legalVersion,
        ArtworkModel model
    );

    error OnlyArtist(address caller);
    error ZeroAddress();
    error RoyaltyTooHigh(uint96 royaltyBps, uint96 maxRoyaltyBps);
    error EmptyTokenURI();
    error EmptyArtworkHash();
    error EmptyLegalTermsHash();
    error EmptyLegalVersion();

    /// @param name_ Collection name.
    /// @param symbol_ Collection symbol.
    /// @param artist_ The artist; the only minter, forever.
    /// @param royaltySplitter_ Immutable splitter receiving royalties.
    /// @param royaltyBps_ Royalty in basis points (700 = 7%). Deployment
    ///        parameter; capped at 2000.
    /// @param contractURI_ Collection-level metadata URI (marketplaces).
    constructor(
        string memory name_,
        string memory symbol_,
        address artist_,
        address royaltySplitter_,
        uint96 royaltyBps_,
        string memory contractURI_
    ) ERC721(name_, symbol_) {
        if (artist_ == address(0) || royaltySplitter_ == address(0)) revert ZeroAddress();
        if (royaltyBps_ > MAX_ROYALTY_BPS) revert RoyaltyTooHigh(royaltyBps_, MAX_ROYALTY_BPS);

        artist = artist_;
        royaltySplitter = royaltySplitter_;
        royaltyBps = royaltyBps_;
        _contractURI = contractURI_;

        // Set once, here in the constructor. ERC2981's setters are
        // internal-only and are never exposed by this contract.
        _setDefaultRoyalty(royaltySplitter_, royaltyBps_);
    }

    /// @notice Mint one artwork token. Only the artist can call this.
    /// @param to First owner (usually the artist, who then lists it).
    /// @param tokenURI_ Metadata URI (e.g. ipfs://...). Immutable per token.
    /// @param artworkHash Hash of the artwork; must be non-zero.
    /// @param legalTermsHash Hash of the legal-terms document; non-zero.
    /// @param legalVersion Legal-terms version label, e.g. "v1.0".
    /// @param model PhysicalCertificate or DigitalLicense.
    /// @return tokenId The newly minted token id (sequential from 1).
    function mint(
        address to,
        string calldata tokenURI_,
        bytes32 artworkHash,
        bytes32 legalTermsHash,
        string calldata legalVersion,
        ArtworkModel model
    ) external returns (uint256 tokenId) {
        if (msg.sender != artist) revert OnlyArtist(msg.sender);
        if (to == address(0)) revert ZeroAddress();
        if (bytes(tokenURI_).length == 0) revert EmptyTokenURI();
        if (artworkHash == bytes32(0)) revert EmptyArtworkHash();
        if (legalTermsHash == bytes32(0)) revert EmptyLegalTermsHash();
        if (bytes(legalVersion).length == 0) revert EmptyLegalVersion();

        tokenId = _nextTokenId++;
        // Write the record before _safeMint so a receiver hook can never
        // observe (or race) a token without its record.
        _tokenURIs[tokenId] = tokenURI_;
        _records[tokenId] = ArtworkRecord({
            artworkHash: artworkHash,
            legalTermsHash: legalTermsHash,
            legalVersion: legalVersion,
            model: model,
            mintedAt: uint64(block.timestamp)
        });

        _safeMint(to, tokenId);
        emit ArtworkMinted(tokenId, to, artworkHash, legalTermsHash, legalVersion, model);
    }

    /// @notice Total tokens minted so far.
    function totalMinted() external view returns (uint256) {
        return _nextTokenId - 1;
    }

    /// @notice The immutable artwork record for `tokenId`.
    function artworkRecord(uint256 tokenId) external view returns (ArtworkRecord memory) {
        _requireOwned(tokenId);
        return _records[tokenId];
    }

    /// @notice Collection-level metadata URI (OpenSea-style `contractURI`).
    function contractURI() external view returns (string memory) {
        return _contractURI;
    }

    function tokenURI(uint256 tokenId) public view override returns (string memory) {
        _requireOwned(tokenId);
        return _tokenURIs[tokenId];
    }

    function supportsInterface(bytes4 interfaceId)
        public
        view
        override(ERC721, ERC2981)
        returns (bool)
    {
        return super.supportsInterface(interfaceId);
    }
}
