import React, { useState, useEffect, useRef } from 'react';
import { Search, ShoppingBag, X, Plus, ArrowRight } from 'lucide-react';
import Logo from './Logo';

export default function Navbar({
  searchTerm,
  setSearchTerm,
  searchResults = [],
  onSelectProduct,
  onAddToCart,
  onSearchSubmit,
  onCartClick,
  cartCount,
  onLogoClick
}) {
  const [isDropdownOpen, setIsDropdownOpen] = useState(false);
  const navRef = useRef(null);

  const trimmedQuery = (searchTerm || '').trim();
  const showDropdown = isDropdownOpen && trimmedQuery.length > 0;
  const previewResults = searchResults.slice(0, 8);

  useEffect(() => {
    const handleOutsideClick = (e) => {
      if (navRef.current && !navRef.current.contains(e.target)) {
        setIsDropdownOpen(false);
      }
    };
    const handleEscape = (e) => {
      if (e.key === 'Escape') {
        setIsDropdownOpen(false);
      }
    };
    document.addEventListener('pointerdown', handleOutsideClick);
    window.addEventListener('keydown', handleEscape);
    return () => {
      document.removeEventListener('pointerdown', handleOutsideClick);
      window.removeEventListener('keydown', handleEscape);
    };
  }, []);

  const handleFormSubmit = (e) => {
    e.preventDefault();
    if (!trimmedQuery) return;
    setIsDropdownOpen(false);
    if (document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }
    if (onSearchSubmit) onSearchSubmit();
  };

  const handleResultClick = (product) => {
    setIsDropdownOpen(false);
    if (onSelectProduct) onSelectProduct(product);
  };

  const handleViewAllResults = () => {
    setIsDropdownOpen(false);
    if (onSearchSubmit) onSearchSubmit();
  };

  const handleClearSearch = () => {
    setSearchTerm('');
    setIsDropdownOpen(false);
  };

  return (
    <nav className="navbar glass" ref={navRef}>
      <div className="container navbar-container">
        {/* Brand Logo */}
        <div className="navbar-logo" onClick={onLogoClick}>
          <Logo />
          <span className="logo-text">
            KENYAK<span style={{ color: 'var(--neon-yellow)' }}>.</span>
          </span>
        </div>

        {/* Search Bar (Desktop) */}
        <form className="navbar-search-wrapper" onSubmit={handleFormSubmit} role="search">
          <input
            type="search"
            enterKeyHint="search"
            placeholder="Search anime, tech, meme stickers..."
            value={searchTerm}
            onFocus={() => setIsDropdownOpen(true)}
            onChange={(e) => {
              setSearchTerm(e.target.value);
              setIsDropdownOpen(true);
            }}
            className="navbar-search-input"
            aria-label="Search stickers"
          />
          <Search className="search-icon" size={16} />
          {searchTerm && (
            <button
              type="button"
              onClick={handleClearSearch}
              className="navbar-search-clear"
              aria-label="Clear search"
            >
              <X size={14} />
            </button>
          )}
        </form>

        {/* Right Controls */}
        <div className="navbar-actions">
          {/* Mobile Search Bar */}
          <form className="mobile-search-bar" onSubmit={handleFormSubmit} role="search">
            <input
              type="search"
              enterKeyHint="search"
              placeholder="Search..."
              value={searchTerm}
              onFocus={() => setIsDropdownOpen(true)}
              onChange={(e) => {
                setSearchTerm(e.target.value);
                setIsDropdownOpen(true);
              }}
              aria-label="Search stickers"
            />
            {searchTerm && (
              <button
                type="button"
                onClick={handleClearSearch}
                className="mobile-search-clear"
                aria-label="Clear search"
              >
                <X size={12} />
              </button>
            )}
          </form>

          {/* Cart Trigger */}
          <button
            onClick={onCartClick}
            className="cart-toggle-btn"
            aria-label="Open Cart"
          >
            <ShoppingBag size={20} />
            {cartCount > 0 && (
              <span className="cart-badge">
                {cartCount}
              </span>
            )}
          </button>
        </div>
      </div>

      {/* Live Search Results Dropdown */}
      {showDropdown && (
        <div className="navbar-search-dropdown">
          <div className="container">
            <div className="navbar-search-dropdown-card">
              <div className="search-dropdown-header">
                <span>
                  <strong>{searchResults.length}</strong> match{searchResults.length === 1 ? '' : 'es'} for &ldquo;{trimmedQuery}&rdquo;
                </span>
                {searchResults.length > 0 && (
                  <button
                    type="button"
                    onClick={handleViewAllResults}
                    className="search-dropdown-viewall"
                  >
                    See all in Catalog <ArrowRight size={13} />
                  </button>
                )}
              </div>

              {previewResults.length === 0 ? (
                <div className="search-dropdown-empty">
                  <p>No stickers found matching &ldquo;{trimmedQuery}&rdquo;.</p>
                  <button
                    type="button"
                    onClick={handleClearSearch}
                    className="search-dropdown-clear-btn"
                  >
                    Clear Search
                  </button>
                </div>
              ) : (
                <div className="search-dropdown-list">
                  {previewResults.map((item) => (
                    <div
                      key={item.id}
                      className="search-dropdown-row"
                      onClick={() => handleResultClick(item)}
                      role="button"
                      tabIndex={0}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          handleResultClick(item);
                        }
                      }}
                    >
                      <img
                        src={item.image}
                        alt={item.name}
                        className="search-dropdown-thumb"
                        loading="lazy"
                      />
                      <div className="search-dropdown-meta">
                        <span className="search-dropdown-title">{item.name}</span>
                        <span className="search-dropdown-sub">
                          ₹{item.price}
                          {item.compareAtPrice > item.price && (
                            <del>₹{item.compareAtPrice}</del>
                          )}
                          <span className="search-dropdown-cat">{item.category}</span>
                        </span>
                      </div>
                      {onAddToCart && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onAddToCart(item);
                          }}
                          className="search-dropdown-add-btn"
                          title={`Add ${item.name} to Bag`}
                          aria-label={`Add ${item.name} to Bag`}
                        >
                          <Plus size={14} /> Add
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </nav>
  );
}
