import React, { useState, useEffect, useRef } from 'react';
import { ArrowRight, Laptop, ChevronLeft, ChevronRight } from 'lucide-react';

export const DEFAULT_HERO_SLIDES = [
  { id: 'hero-default-1', url: '/hero/hero-1.jpg', order: 1 },
  { id: 'hero-default-2', url: '/hero/hero-2.jpg', order: 2 },
  { id: 'hero-default-3', url: '/hero/hero-3.jpg', order: 3 }
];

export default function Hero({
  onShopNow,
  onPlaygroundClick,
  marqueeText,
  slides,
  heroOverlayOpacity = 0.18
}) {
  const defaultMarquee = [
    "⚡ WATERPROOF VINYL STICKERS",
    "🔥 5000+ PREMIUM DESIGNS",
    "🚛 FREE SHIPPING OVER ₹199"
  ];
  const marqueeItems = Array(6).fill(marqueeText || defaultMarquee).flat();

  const activeSlides = Array.isArray(slides) && slides.length > 0 ? slides : DEFAULT_HERO_SLIDES;
  const totalSlides = activeSlides.length;

  const [activeIndex, setActiveIndex] = useState(0);
  const [isPaused, setIsPaused] = useState(false);
  const touchStartXRef = useRef(0);
  const touchResumeTimerRef = useRef(null);

  useEffect(() => {
    return () => {
      if (touchResumeTimerRef.current) clearTimeout(touchResumeTimerRef.current);
    };
  }, []);

  // Keep index valid if admin deletes slides
  useEffect(() => {
    if (activeIndex >= totalSlides) {
      setActiveIndex(0);
    }
  }, [activeIndex, totalSlides]);

  // Auto-scroll every 2.5 seconds (pauses on hover/touch)
  useEffect(() => {
    if (totalSlides <= 1 || isPaused) return;
    const timer = setInterval(() => {
      setActiveIndex((prev) => (prev + 1) % totalSlides);
    }, 2500);
    return () => clearInterval(timer);
  }, [totalSlides, isPaused]);

  const handlePrev = () => {
    setActiveIndex((prev) => (prev - 1 + totalSlides) % totalSlides);
  };

  const handleNext = () => {
    setActiveIndex((prev) => (prev + 1) % totalSlides);
  };

  const handleTouchStart = (e) => {
    setIsPaused(true);
    touchStartXRef.current = e.touches[0].clientX;
  };

  const handleTouchEnd = (e) => {
    const deltaX = e.changedTouches[0].clientX - touchStartXRef.current;
    if (Math.abs(deltaX) > 40) {
      if (deltaX < 0) handleNext();
      else handlePrev();
    }
    if (touchResumeTimerRef.current) clearTimeout(touchResumeTimerRef.current);
    touchResumeTimerRef.current = setTimeout(() => setIsPaused(false), 3000);
  };

  const clampedOverlay = Math.min(Math.max(Number(heroOverlayOpacity ?? 0.18), 0), 0.75);

  // Desktop shows up to 3 lookbook portrait frames side-by-side without distortion; cycles through all slides
  const desktopCount = Math.min(3, totalSlides);
  const desktopFrames = Array.from({ length: desktopCount }, (_, offset) => {
    const slideIdx = (activeIndex + offset) % totalSlides;
    return {
      slide: activeSlides[slideIdx],
      slideIdx
    };
  });

  return (
    <section
      className="hero-section hero-lookbook-section"
      onMouseEnter={() => setIsPaused(true)}
      onMouseLeave={() => setIsPaused(false)}
      onTouchStart={handleTouchStart}
      onTouchEnd={handleTouchEnd}
    >
      {/* Announcement Marquee */}
      <div className="marquee-container" style={{ zIndex: 5, position: 'relative' }}>
        <div className="marquee-content">
          {marqueeItems.map((text, idx) => (
            <span key={idx}>
              {text} <span style={{ opacity: 0.35 }}>•</span>
            </span>
          ))}
        </div>
      </div>

      {/* Lookbook Auto-Scrolling Media Stage */}
      <div className="hero-lookbook-stage">
        {/* Desktop: Multi-Frame Editorial Strip */}
        <div
          className="hero-lookbook-desktop"
          style={{ gridTemplateColumns: `repeat(${desktopCount}, 1fr)` }}
        >
          {desktopFrames.map(({ slide, slideIdx }, pos) => (
            <div
              key={`${slide.id}-${pos}`}
              className={`hero-desktop-frame ${pos === 0 ? 'is-lead' : ''}`}
              onClick={() => setActiveIndex(slideIdx)}
            >
              <img
                src={slide.url}
                alt={`KENYAK Lookbook ${slideIdx + 1}`}
                loading="eager"
                decoding="async"
                className="hero-lookbook-img"
              />
            </div>
          ))}
        </div>

        {/* Mobile: Full-Width Smooth Auto-Sliding Carousel */}
        <div className="hero-lookbook-mobile">
          <div
            className="hero-mobile-track"
            style={{ transform: `translateX(-${activeIndex * 100}%)` }}
          >
            {activeSlides.map((slide, idx) => (
              <div key={slide.id || idx} className="hero-mobile-slide">
                <img
                  src={slide.url}
                  alt={`KENYAK Lookbook ${idx + 1}`}
                  loading={idx === 0 ? 'eager' : 'lazy'}
                  decoding="async"
                  className="hero-lookbook-img"
                />
              </div>
            ))}
          </div>
        </div>

        {/* Contrast Gradient Overlay so bottom CTA & dots always pop cleanly */}
        <div
          className="hero-lookbook-overlay"
          style={{
            background: `linear-gradient(180deg, rgba(0,0,0,${(clampedOverlay * 0.45).toFixed(2)}) 0%, rgba(0,0,0,${clampedOverlay.toFixed(2)}) 55%, rgba(0,0,0,${Math.min(clampedOverlay + 0.42, 0.85).toFixed(2)}) 100%)`
          }}
        />

        {/* Prev / Next Navigation Arrows */}
        {totalSlides > 1 && (
          <>
            <button
              type="button"
              onClick={handlePrev}
              className="hero-nav-arrow prev"
              aria-label="Previous lookbook photo"
            >
              <ChevronLeft size={20} />
            </button>
            <button
              type="button"
              onClick={handleNext}
              className="hero-nav-arrow next"
              aria-label="Next lookbook photo"
            >
              <ChevronRight size={20} />
            </button>
          </>
        )}

        {/* Bottom Centered CTAs + Slide Dots */}
        <div className="container hero-lookbook-footer">
          <div className="hero-buttons">
            <button
              onClick={onShopNow}
              className="btn-neon-yellow"
              style={{ minWidth: '185px' }}
            >
              Shop Stickers <ArrowRight size={16} />
            </button>

            {onPlaygroundClick && (
              <button
                onClick={onPlaygroundClick}
                className="btn-neon-purple"
                style={{ minWidth: '220px' }}
              >
                Sticker Playground <Laptop size={16} />
              </button>
            )}
          </div>

          {totalSlides > 1 && (
            <div className="hero-dots-row" role="tablist" aria-label="Hero lookbook slides">
              {activeSlides.map((slide, idx) => (
                <button
                  key={slide.id || idx}
                  type="button"
                  onClick={() => setActiveIndex(idx)}
                  className={`hero-dot-btn ${idx === activeIndex ? 'active' : ''}`}
                  aria-label={`View slide ${idx + 1}`}
                  aria-selected={idx === activeIndex}
                />
              ))}
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
