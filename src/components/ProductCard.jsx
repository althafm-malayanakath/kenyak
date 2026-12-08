import React from 'react';
import { Star, Plus, Crown } from 'lucide-react';

export default function ProductCard({ product, onAddToCart, onPlaygroundAdd, onSelectProduct, rank, priority = false }) {
  const handleMouseMove = (e) => {
    if (window.matchMedia && !window.matchMedia('(hover: hover)').matches) return;
    const card = e.currentTarget;
    const box = card.getBoundingClientRect();
    const x = e.clientX - box.left - box.width / 2;
    const y = e.clientY - box.top - box.height / 2;
    const rotX = -(y / box.height) * 24;
    const rotY = (x / box.width) * 24;
    card.style.transform = `perspective(600px) rotateX(${rotX}deg) rotateY(${rotY}deg) scale3d(1.02, 1.02, 1.02)`;
  };

  const handleMouseLeave = (e) => {
    const card = e.currentTarget;
    card.style.transform = 'perspective(600px) rotateX(0deg) rotateY(0deg) scale3d(1, 1, 1)';
  };

  const discountPercent = product.compareAtPrice > product.price
    ? Math.round(((product.compareAtPrice - product.price) / product.compareAtPrice) * 100)
    : 0;

  return (
    <div
      onMouseMove={handleMouseMove}
      onMouseLeave={handleMouseLeave}
      onClick={() => onSelectProduct && onSelectProduct(product)}
      className="product-card"
      role={onSelectProduct ? 'button' : undefined}
      tabIndex={onSelectProduct ? 0 : undefined}
      onKeyDown={(e) => {
        if (onSelectProduct && (e.key === 'Enter' || e.key === ' ')) {
          e.preventDefault();
          onSelectProduct(product);
        }
      }}
    >
      {/* Product Image Panel */}
      <div className="card-image-wrapper">
        <img
          src={product.image}
          alt={product.name}
          width="300"
          height="300"
          loading={priority ? 'eager' : 'lazy'}
          decoding="async"
          fetchPriority={priority ? 'high' : 'auto'}
          className="card-image"
        />

        {/* Badges & Rank */}
        <div className="card-badges-container">
          {rank && (
            <span className={`badge card-rank-badge rank-${rank <= 3 ? rank : 'other'}`}>
              <Crown size={11} /> #{rank} {rank === 1 ? 'BESTSELLER' : rank <= 3 ? 'TOP PICK' : 'HALL OF FAME'}
            </span>
          )}
          {product.badge && !rank && (
            <span className={`badge badge-${product.badgeColor || 'yellow'}`}>
              {product.badge}
            </span>
          )}
          {discountPercent > 0 && (
            <span className="badge badge-discount">
              {discountPercent}% OFF
            </span>
          )}
        </div>

        {/* Playground Quick Add Link (Hidden when playground is disabled) */}
        {onPlaygroundAdd && (
          <button
            onClick={() => onPlaygroundAdd(product)}
            className="try-on-btn"
          >
            ⚡ Try on Mockup
          </button>
        )}
      </div>

      {/* Product Details Panel */}
      <div className="card-details-panel">
        <div>
          {/* Rating */}
          <div className="card-rating-row">
            <div className="stars-list">
              {Array.from({ length: 5 }).map((_, i) => (
                <Star
                  key={i}
                  size={12}
                  className={i < Math.floor(product.rating) ? 'star-filled' : 'star-empty'}
                />
              ))}
            </div>
            <span className="rating-score">
              {product.rating} ({product.reviewCount})
            </span>
          </div>

          <h3 className="card-title">
            {product.name}
          </h3>
        </div>

        <div>
          {/* Price & Cart CTA */}
          <div className="card-price-row">
            <div className="price-cols">
              <span className="price-original">
                ₹{product.compareAtPrice}
              </span>
              <span className="price-current">
                ₹{product.price}
              </span>
            </div>

            <button
              onClick={(e) => {
                e.stopPropagation();
                onAddToCart(product);
              }}
              className="card-add-btn"
              title="Add to Cart"
            >
              <Plus size={20} strokeWidth={3} />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
