import React, { useState, useEffect, useRef } from 'react';
import { X, Star, Plus, Minus, ShoppingBag, Check, Sun, Moon, ZoomIn, ZoomOut, ArrowRight } from 'lucide-react';

export default function ProductDetailModal({ product, allProducts = [], onClose, onAddToCart, onSelectProduct, onViewAll }) {
  const [quantity, setQuantity] = useState(1);
  const [surfaceTheme, setSurfaceTheme] = useState('light'); // 'light' | 'dark'
  const [isZoomed, setIsZoomed] = useState(false);
  const scrollBodyRef = useRef(null);

  // Reset controls when switching to another sticker
  useEffect(() => {
    setQuantity(1);
    setIsZoomed(false);
    if (scrollBodyRef.current) {
      scrollBodyRef.current.scrollTop = 0;
    }
  }, [product?.id]);

  // Close on Escape key & lock background scroll while open
  useEffect(() => {
    if (!product) return;
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      document.body.style.overflow = prevOverflow;
    };
  }, [product, onClose]);

  if (!product) return null;

  const discountPercent = product.compareAtPrice > product.price
    ? Math.round(((product.compareAtPrice - product.price) / product.compareAtPrice) * 100)
    : 0;
  const savingsAmount = Math.max((product.compareAtPrice || 0) - product.price, 0);

  const features = Array.isArray(product.features) && product.features.length > 0
    ? product.features
    : ['100% Waterproof Vinyl', 'Scratch & UV Resistant', 'Residue-free removal'];

  // Pick up to 4 related stickers from same category, falling back to other bestsellers
  const sameCategory = allProducts.filter((p) => p.id !== product.id && p.category === product.category);
  const otherPicks = allProducts.filter((p) => p.id !== product.id && p.category !== product.category);
  const relatedProducts = [...sameCategory, ...otherPicks].slice(0, 4);

  const handleConfirmAdd = () => {
    onAddToCart(product, quantity);
    onClose();
  };

  return (
    <div
      className="modal-backdrop product-detail-backdrop"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label={product.name}
    >
      <div
        className="product-detail-modal"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Mobile Top Bar (Clean non-overlapping header on small screens) */}
        <div className="detail-mobile-topbar">
          <span className="detail-mobile-grabber" aria-hidden="true"></span>
          <span className="detail-mobile-topbar-label">
            {(product.category || 'sticker').toUpperCase()} PREVIEW
          </span>
          <button
            type="button"
            onClick={onClose}
            className="detail-mobile-close-btn"
            aria-label="Close preview"
          >
            <X size={18} />
          </button>
        </div>

        {/* Desktop Floating Close Button */}
        <button
          type="button"
          onClick={onClose}
          className="product-detail-close-btn"
          aria-label="Close preview"
        >
          <X size={20} />
        </button>

        <div ref={scrollBodyRef} className="product-detail-scroll">
          {/* Split Quick-View Grid */}
          <div className="product-detail-grid">
            {/* Left / Top: Image Stage */}
            <div className={`product-detail-stage ${surfaceTheme === 'dark' ? 'is-dark' : 'is-light'}`}>
              {/* Top Controls: Light / Dark Surface & Zoom */}
              <div className="stage-controls-bar">
                <div className="surface-toggle-group" role="group" aria-label="Surface preview color">
                  <button
                    type="button"
                    onClick={() => setSurfaceTheme('light')}
                    className={`surface-toggle-btn ${surfaceTheme === 'light' ? 'active' : ''}`}
                    title="Preview on light surface"
                  >
                    <Sun size={13} /> Light
                  </button>
                  <button
                    type="button"
                    onClick={() => setSurfaceTheme('dark')}
                    className={`surface-toggle-btn ${surfaceTheme === 'dark' ? 'active' : ''}`}
                    title="Preview on dark surface"
                  >
                    <Moon size={13} /> Dark
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => setIsZoomed((z) => !z)}
                  className={`stage-zoom-btn ${isZoomed ? 'active' : ''}`}
                  title={isZoomed ? 'Reset zoom' : 'Zoom sticker'}
                >
                  {isZoomed ? <ZoomOut size={15} /> : <ZoomIn size={15} />}
                  <span>{isZoomed ? '1.0x' : 'Zoom'}</span>
                </button>
              </div>

              {/* Badges row in clean flow below controls */}
              {(product.badge || discountPercent > 0) && (
                <div className="stage-badges">
                  {product.badge && (
                    <span className="badge badge-yellow">{product.badge}</span>
                  )}
                  {discountPercent > 0 && (
                    <span className="badge badge-discount">{discountPercent}% OFF</span>
                  )}
                </div>
              )}

              {/* Sticker Image */}
              <div
                className={`stage-image-box ${isZoomed ? 'is-zoomed' : ''}`}
                onClick={() => setIsZoomed((z) => !z)}
                title={isZoomed ? 'Click to reset zoom' : 'Click to zoom in'}
              >
                <img
                  src={product.image}
                  alt={product.name}
                  className="stage-sticker-img"
                />
              </div>

              <span className="stage-surface-caption">
                {surfaceTheme === 'dark' ? 'Matte Black' : 'Clean White'} preview • Tap image to {isZoomed ? 'reset' : 'zoom'}
              </span>
            </div>

            {/* Right / Bottom: Details & Purchase */}
            <div className="product-detail-info">
              <div className="detail-meta-top">
                <span className="detail-category-tag">
                  {(product.category || 'sticker').toUpperCase()} COLLECTION
                </span>
                <div className="detail-rating">
                  <div className="stars-list">
                    {Array.from({ length: 5 }).map((_, i) => (
                      <Star
                        key={i}
                        size={13}
                        className={i < Math.floor(product.rating || 4.8) ? 'star-filled' : 'star-empty'}
                      />
                    ))}
                  </div>
                  <span>{product.rating || 4.9} ({product.reviewCount || 120})</span>
                </div>
              </div>

              <h2 className="detail-title">{product.name}</h2>

              <div className="detail-price-box">
                <span className="detail-price-current">₹{product.price}</span>
                {product.compareAtPrice > product.price && (
                  <>
                    <span className="detail-price-original">₹{product.compareAtPrice}</span>
                    <span className="detail-save-pill">SAVE ₹{savingsAmount}</span>
                  </>
                )}
              </div>

              <p className="detail-description">
                {product.description || 'Die-cut waterproof vinyl sticker engineered for laptops, water bottles, helmets, and phone cases.'}
              </p>

              {/* Specs & Features List */}
              <div className="detail-specs-card">
                <span className="detail-specs-heading">Vinyl Specs &amp; Quality</span>
                <ul className="detail-specs-list">
                  {features.map((feat, idx) => (
                    <li key={idx}>
                      <span className="spec-check-dot"><Check size={11} strokeWidth={3} /></span>
                      <span>{feat}</span>
                    </li>
                  ))}
                </ul>
              </div>

              {/* Quantity & Add to Bag Bar */}
              <div className="detail-purchase-bar">
                <div className="detail-qty-picker" aria-label="Quantity">
                  <button
                    type="button"
                    onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                    className="detail-qty-btn"
                    disabled={quantity <= 1}
                    aria-label="Decrease quantity"
                  >
                    <Minus size={15} />
                  </button>
                  <span className="detail-qty-value">{quantity}</span>
                  <button
                    type="button"
                    onClick={() => setQuantity((q) => q + 1)}
                    className="detail-qty-btn"
                    aria-label="Increase quantity"
                  >
                    <Plus size={15} />
                  </button>
                </div>

                <button
                  type="button"
                  onClick={handleConfirmAdd}
                  className="btn-bw-primary detail-add-btn"
                >
                  <ShoppingBag size={17} />
                  <span>Add to Bag • ₹{product.price * quantity}</span>
                </button>
              </div>
            </div>
          </div>

          {/* Option 1: Similar Drops Mini Product Cards Grid (2 Col Mobile / 4 Col Desktop) */}
          {relatedProducts.length > 0 && (
            <div className="detail-related-section">
              <div className="detail-related-header">
                <h3>Similar Drops</h3>
                <span>Tap card to preview <ArrowRight size={13} /></span>
              </div>

              <div className="detail-related-grid">
                {relatedProducts.map((rel) => {
                  const relDiscount = rel.compareAtPrice > rel.price
                    ? Math.round(((rel.compareAtPrice - rel.price) / rel.compareAtPrice) * 100)
                    : 0;
                  return (
                    <div
                      key={rel.id}
                      role="button"
                      tabIndex={0}
                      onClick={() => onSelectProduct(rel)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          onSelectProduct(rel);
                        }
                      }}
                      className="detail-related-card"
                    >
                      <div className="detail-related-thumb">
                        <img src={rel.image} alt={rel.name} loading="lazy" />
                        {relDiscount > 0 && (
                          <span className="detail-related-discount">{relDiscount}% OFF</span>
                        )}
                      </div>

                      <div className="detail-related-body">
                        <span className="detail-related-name">{rel.name}</span>
                        <div className="detail-related-footer">
                          <div className="detail-related-prices">
                            <span className="detail-related-price">₹{rel.price}</span>
                            {rel.compareAtPrice > rel.price && (
                              <span className="detail-related-compare">₹{rel.compareAtPrice}</span>
                            )}
                          </div>
                          <button
                            type="button"
                            className="detail-related-quick-add"
                            title={`Add ${rel.name} to Bag`}
                            aria-label={`Add ${rel.name} to Bag`}
                            onClick={(e) => {
                              e.stopPropagation();
                              onAddToCart(rel, 1);
                            }}
                          >
                            <Plus size={14} strokeWidth={3} />
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>

              {onViewAll && (
                <div className="detail-view-all-wrap">
                  <button
                    type="button"
                    onClick={onViewAll}
                    className="btn-bw-secondary detail-view-all-btn"
                  >
                    <span>View All Stickers ({allProducts.length})</span>
                    <ArrowRight size={15} />
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
