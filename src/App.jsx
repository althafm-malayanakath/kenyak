import React, { useState, useEffect, useRef, useMemo, lazy, Suspense } from 'react';
import Navbar from './components/Navbar';
import Hero, { DEFAULT_HERO_SLIDES } from './components/Hero';
import ProductCard from './components/ProductCard';
import Logo from './components/Logo';
import { PRODUCTS, MYSTERY_PRODUCTS } from './data/products';
import { Mail, Instagram, Twitter, Phone, Flame, Sparkles, ArrowRight, ChevronRight, ChevronLeft, Crown, Check } from 'lucide-react';

const CartDrawer = lazy(() => import('./components/CartDrawer'));
const CheckoutModal = lazy(() => import('./components/CheckoutModal'));
const ProductDetailModal = lazy(() => import('./components/ProductDetailModal'));
const AdminPortal = lazy(() => import('./components/AdminPortal'));

const PRODUCTS_CACHE_KEY = 'kenyak_products_v2';
const SETTINGS_CACHE_KEY = 'kenyak_settings_v3';
const HERO_SLIDES_CACHE_KEY = 'kenyak_hero_slides_v1';

export default function App() {
  // Cart state persisted in localStorage
  const [cart, setCart] = useState(() => {
    const savedCart = localStorage.getItem('kenyak_cart');
    return savedCart ? JSON.parse(savedCart) : [];
  });

  // Playground state
  const [playgroundStickers, setPlaygroundStickers] = useState([]);

  // Search & Filter state
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('all');
  const [visibleCount, setVisibleCount] = useState(16);

  // Modal/Drawer controls
  const [isCartOpen, setIsCartOpen] = useState(false);
  const [isCheckoutOpen, setIsCheckoutOpen] = useState(false);
  const [isAdminOpen, setIsAdminOpen] = useState(false);
  const [selectedProduct, setSelectedProduct] = useState(null);
  const [addedToast, setAddedToast] = useState(null);
  const [newsletterEmail, setNewsletterEmail] = useState('');
  const [newsletterStatus, setNewsletterStatus] = useState('');
  const [legalDialog, setLegalDialog] = useState(null); // 'privacy' | 'terms' | null
  const toastTimerRef = useRef(null);
  const [lastFooterClick, setLastFooterClick] = useState(0);
  const [clickCount, setClickCount] = useState(0);

  const handleFooterClick = () => {
    const now = Date.now();
    if (now - lastFooterClick < 800) {
      const nextCount = clickCount + 1;
      setClickCount(nextCount);
      if (nextCount >= 4) { // 5 quick taps
        setIsAdminOpen(true);
        setClickCount(0);
      }
    } else {
      setClickCount(1);
    }
    setLastFooterClick(now);
  };

  // Dynamic Site Settings State (initialized instantly from cache or defaults)
  const [siteSettings, setSiteSettings] = useState(() => {
    const defaults = {
      heroTitle: "STICK. WEAR. \nEXPRESS YOURSELF",
      heroSubtitle: "Customize your laptop, water bottle, helmet, or smartphone with waterproof, scratch-resistant vinyl decals. Starting at just ₹10! Over 10 Lakh happy customers.",
      heroMediaType: "video",
      heroVideoUrl: "/vedios/WhatsApp Video 2026-07-13 at 9.11.02 PM.mp4",
      heroImageUrl: "",
      heroOverlayOpacity: 0.15,
      marqueeText: ["⚡ WATERPROOF VINYL STICKERS", "🔥 5000+ PREMIUM DESIGNS", "🚛 FREE SHIPPING OVER ₹199"],
      contactEmail: "wecare@kenyak.xyz",
      contactPhone: "+91 75062 32907",
      contactAddress: "R.T. Road, Behind Rajshree Cinema, Dahisar East, Mumbai, MH - 400068.",
      freeShippingThreshold: 199,
      mysteryStickerPrice: 19,
      mysteryDecalPrice: 25,
      hotSectionTitle: "Hot Drops & Viral Picks",
      hotSectionSubtitle: "High-voltage drops, viral holographic designs & fastest-selling vinyl stickers generating heat.",
      bestsellerSectionTitle: "The Hall of Fame",
      bestsellerSectionSubtitle: "Our top-rated, battle-tested waterproof vinyl stickers loved by 1,000+ creators.",
      categoriesSectionTitle: "Explore Collections",
      categoriesSectionSubtitle: "Tap a universe to explore handpicked decals engineered for your laptops, bottles & rigs."
    };
    try {
      const cached = localStorage.getItem(SETTINGS_CACHE_KEY);
      if (cached) return { ...defaults, ...JSON.parse(cached) };
    } catch { /* ignore */ }
    return defaults;
  });

  // Dynamic Products List State (0ms instant load from cache or bundled catalog)
  const [products, setProducts] = useState(() => {
    try {
      const cached = localStorage.getItem(PRODUCTS_CACHE_KEY);
      if (cached) {
        const parsed = JSON.parse(cached);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch { /* ignore */ }
    return PRODUCTS;
  });

  // Dynamic Hero Lookbook Slides State (0ms instant load from cache or 3 default photos)
  const [heroSlides, setHeroSlides] = useState(() => {
    try {
      const cached = localStorage.getItem(HERO_SLIDES_CACHE_KEY);
      if (cached) {
        const parsed = JSON.parse(cached);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch { /* ignore */ }
    return DEFAULT_HERO_SLIDES;
  });

  // Sync cart with localStorage
  useEffect(() => {
    localStorage.setItem('kenyak_cart', JSON.stringify(cart));
  }, [cart]);

  // Keyboard shortcut listener (Ctrl+Shift+A) to open Admin Portal
  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.ctrlKey && e.shiftKey && e.key.toLowerCase() === 'a') {
        e.preventDefault();
        setIsAdminOpen(prev => !prev);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  // Background Stale-While-Revalidate Sync from Firestore (deferred so initial paint is 0ms)
  useEffect(() => {
    let cancelled = false;

    const syncFromCloud = async () => {
      try {
        const [{ db, isFirebaseConfigured }, { collection, getDocs, getDoc, doc }] = await Promise.all([
          import('./firebase'),
          import('firebase/firestore')
        ]);

        if (!isFirebaseConfigured || !db || cancelled) return;

        const [productsSnap, settingsSnap, slidesSnap] = await Promise.all([
          getDocs(collection(db, 'products')),
          getDoc(doc(db, 'settings', 'config')),
          getDocs(collection(db, 'heroSlides'))
        ]);

        if (cancelled) return;

        if (!productsSnap.empty) {
          const items = productsSnap.docs.map(d => d.data());
          items.sort((a, b) => a.id - b.id);
          const nextJson = JSON.stringify(items);
          const prevJson = localStorage.getItem(PRODUCTS_CACHE_KEY);
          if (nextJson !== prevJson) {
            setProducts(items);
            try {
              localStorage.setItem(PRODUCTS_CACHE_KEY, nextJson);
            } catch { /* quota safe */ }
          }
        }

        if (settingsSnap.exists()) {
          const remoteSettings = settingsSnap.data();
          const nextSettingsJson = JSON.stringify(remoteSettings);
          const prevSettingsJson = localStorage.getItem(SETTINGS_CACHE_KEY);
          if (nextSettingsJson !== prevSettingsJson) {
            setSiteSettings(prev => ({ ...prev, ...remoteSettings }));
            try {
              localStorage.setItem(SETTINGS_CACHE_KEY, nextSettingsJson);
            } catch { /* quota safe */ }
          }
        }

        if (!slidesSnap.empty) {
          const loadedSlides = slidesSnap.docs
            .map(d => ({ id: d.id, ...d.data() }))
            .sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
          const nextSlidesJson = JSON.stringify(loadedSlides);
          const prevSlidesJson = localStorage.getItem(HERO_SLIDES_CACHE_KEY);
          if (nextSlidesJson !== prevSlidesJson) {
            setHeroSlides(loadedSlides);
            try {
              localStorage.setItem(HERO_SLIDES_CACHE_KEY, nextSlidesJson);
            } catch { /* quota safe */ }
          }
        }
      } catch (err) {
        console.warn('Background Firestore sync skipped:', err);
      }
    };

    const timer = typeof window.requestIdleCallback === 'function'
      ? window.requestIdleCallback(() => syncFromCloud(), { timeout: 1200 })
      : setTimeout(syncFromCloud, 350);

    return () => {
      cancelled = true;
      if (typeof window.cancelIdleCallback === 'function' && typeof timer === 'number') {
        window.cancelIdleCallback(timer);
      } else {
        clearTimeout(timer);
      }
    };
  }, []);

  // Keep instant local cache synced whenever Admin updates products/settings
  useEffect(() => {
    try {
      localStorage.setItem(PRODUCTS_CACHE_KEY, JSON.stringify(products));
    } catch { /* ignore */ }
  }, [products]);

  useEffect(() => {
    try {
      localStorage.setItem(SETTINGS_CACHE_KEY, JSON.stringify(siteSettings));
    } catch { /* ignore */ }
  }, [siteSettings]);

  useEffect(() => {
    try {
      localStorage.setItem(HERO_SLIDES_CACHE_KEY, JSON.stringify(heroSlides));
    } catch { /* ignore */ }
  }, [heroSlides]);

  // Categories list
  const categories = [
    { id: 'all', label: 'All Designs' },
    { id: 'tech', label: 'Tech & Dev' },
    { id: 'anime', label: 'Anime & Waifu' },
    { id: 'meme', label: 'Pop Memes' },
    { id: 'skins', label: 'Laptop Skins' },
    { id: 'bumper', label: 'Reflective Bumper' }
  ];

  // Memoized category counts & Story Orbs
  const categoryCounts = useMemo(() => {
    const counts = { all: products.length };
    for (const p of products) {
      counts[p.category] = (counts[p.category] || 0) + 1;
    }
    return counts;
  }, [products]);

  const categoryCards = useMemo(() => [
    {
      id: 'all',
      title: 'All Designs',
      accentColor: '#000000',
      previewImage: products[0]?.image || '/stickers/sticker-001.jpg'
    },
    {
      id: 'tech',
      title: 'Tech & Dev',
      accentColor: '#000000',
      previewImage: products.find(p => p.category === 'tech')?.image || '/stickers/sticker-015.jpg'
    },
    {
      id: 'anime',
      title: 'Anime & Waifu',
      accentColor: '#000000',
      previewImage: products.find(p => p.category === 'anime')?.image || '/stickers/sticker-005.jpg'
    },
    {
      id: 'meme',
      title: 'Pop Memes',
      accentColor: '#000000',
      previewImage: products.find(p => p.category === 'meme')?.image || '/stickers/sticker-012.jpg'
    },
    {
      id: 'skins',
      title: 'Laptop Skins',
      accentColor: '#000000',
      previewImage: products.find(p => p.category === 'skins')?.image || '/stickers/sticker-001.jpg'
    },
    {
      id: 'bumper',
      title: 'Reflective Decals',
      accentColor: '#000000',
      previewImage: products.find(p => p.category === 'bumper')?.image || '/stickers/sticker-010.jpg'
    }
  ], [products]);

  // 1. Hot Items selection (memoized)
  const hotProducts = useMemo(() => {
    const hotBadges = ['HOT ITEM', 'TRENDING', 'NEW DROP', 'HOLOGRAPHIC', 'LIMITED', 'LIMITED DROP'];
    const hot = products
      .filter(p => hotBadges.includes(p.badge) || (p.badge && p.badge.toLowerCase().includes('hot')) || (p.badge && p.badge.toLowerCase().includes('trend')))
      .slice(0, 8);

    if (hot.length < 4) {
      const existingIds = new Set(hot.map(hp => hp.id));
      const additional = [...products]
        .filter(p => !existingIds.has(p.id))
        .sort((a, b) => ((b.compareAtPrice - b.price) / (b.compareAtPrice || 1)) - ((a.compareAtPrice - a.price) / (a.compareAtPrice || 1)))
        .slice(0, 8 - hot.length);
      hot.push(...additional);
    }
    return hot;
  }, [products]);

  // 2. Best Sellers selection (memoized)
  const topSellers = useMemo(() => {
    const hotIds = new Set(hotProducts.map(p => p.id));
    const distinctBestSellers = products.filter(p => p.isBestSeller && !hotIds.has(p.id));
    return distinctBestSellers.length >= 4
      ? distinctBestSellers.slice(0, 8)
      : products.filter(p => p.isBestSeller).slice(0, 8);
  }, [products, hotProducts]);

  const handleCategoryCardClick = (catId) => {
    setSelectedCategory(catId);
    scrollToSection('shop-section');
  };

  // Category Orbs Scrollable & Auto-scroll logic
  const categoryScrollRef = useRef(null);
  const isDownRef = useRef(false);
  const startXRef = useRef(0);
  const scrollLeftStartRef = useRef(0);
  const isDraggingRef = useRef(false);

  const handleMouseDown = (e) => {
    const container = categoryScrollRef.current;
    if (!container) return;
    isDownRef.current = true;
    isDraggingRef.current = false;
    startXRef.current = e.pageX - container.offsetLeft;
    scrollLeftStartRef.current = container.scrollLeft;
    container.classList.add('is-dragging');
  };

  const handleMouseMove = (e) => {
    if (!isDownRef.current) return;
    const container = categoryScrollRef.current;
    if (!container) return;
    e.preventDefault();
    const x = e.pageX - container.offsetLeft;
    const walk = (x - startXRef.current) * 1.4;
    if (Math.abs(walk) > 4) {
      isDraggingRef.current = true;
    }
    container.scrollLeft = scrollLeftStartRef.current - walk;
  };

  const handleMouseUp = () => {
    isDownRef.current = false;
    categoryScrollRef.current?.classList.remove('is-dragging');
    setTimeout(() => {
      isDraggingRef.current = false;
    }, 60);
  };

  const handleManualScroll = (direction) => {
    const container = categoryScrollRef.current;
    if (!container) return;
    const scrollDelta = direction === 'left' ? -280 : 280;
    container.scrollBy({ left: scrollDelta, behavior: 'smooth' });
  };

  useEffect(() => {
    const container = categoryScrollRef.current;
    if (!container) return;

    let animId;
    let isPaused = false;
    let resumeTimer = null;

    const pause = () => {
      isPaused = true;
      if (resumeTimer) clearTimeout(resumeTimer);
    };

    const resumeWithDelay = (delay = 2500) => {
      if (resumeTimer) clearTimeout(resumeTimer);
      resumeTimer = setTimeout(() => {
        isPaused = false;
      }, delay);
    };

    const onPointerEnter = () => pause();
    const onPointerLeave = () => {
      if (!isDownRef.current) resumeWithDelay(1500);
    };
    const onTouchStart = () => pause();
    const onTouchEnd = () => resumeWithDelay(2500);
    const onWheel = () => {
      pause();
      resumeWithDelay(2000);
    };

    container.addEventListener('mouseenter', onPointerEnter);
    container.addEventListener('mouseleave', onPointerLeave);
    container.addEventListener('touchstart', onTouchStart, { passive: true });
    container.addEventListener('touchend', onTouchEnd, { passive: true });
    container.addEventListener('wheel', onWheel, { passive: true });

    let lastTime = performance.now();
    const tick = (now) => {
      const delta = now - lastTime;
      lastTime = now;

      if (!isPaused && !isDownRef.current && container) {
        // Continuous gentle gliding (~30px / sec)
        container.scrollLeft += delta * 0.03;

        // Wrap around seamlessly (cards are duplicated 3x)
        const oneThird = container.scrollWidth / 3;
        if (container.scrollLeft >= oneThird * 2) {
          container.scrollLeft -= oneThird;
        } else if (container.scrollLeft <= 0) {
          container.scrollLeft += oneThird;
        }
      }
      animId = requestAnimationFrame(tick);
    };

    animId = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(animId);
      if (resumeTimer) clearTimeout(resumeTimer);
      container.removeEventListener('mouseenter', onPointerEnter);
      container.removeEventListener('mouseleave', onPointerLeave);
      container.removeEventListener('touchstart', onTouchStart);
      container.removeEventListener('touchend', onTouchEnd);
      container.removeEventListener('wheel', onWheel);
    };
  }, []);

  // Sync cart item names/images with live catalog so cached items never lose titles
  const resolvedCart = useMemo(() => {
    const productsById = new Map();
    for (const p of PRODUCTS) productsById.set(String(p.id), p);
    for (const m of MYSTERY_PRODUCTS) productsById.set(String(m.id), m);
    for (const p of products) productsById.set(String(p.id), p);
    return cart.map((item) => {
      const live = productsById.get(String(item.id));
      if (!live) {
        return { ...item, name: (item.name && String(item.name).trim()) || 'Kenyak Sticker' };
      }
      return {
        ...item,
        name: live.name || item.name || 'Kenyak Sticker',
        image: live.image || item.image
      };
    });
  }, [cart, products]);

  // Cart operations (shows subtle toast without auto-opening Cart Drawer)
  const handleAddToCart = (product, quantityToAdd = 1) => {
    setCart((prevCart) => {
      const existingItem = prevCart.find((item) => item.id === product.id);
      if (existingItem) {
        return prevCart.map((item) =>
          item.id === product.id ? { ...item, quantity: item.quantity + quantityToAdd } : item
        );
      }
      return [...prevCart, { ...product, quantity: quantityToAdd }];
    });

    setAddedToast({ name: product.name, qty: quantityToAdd });
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    toastTimerRef.current = setTimeout(() => {
      setAddedToast(null);
    }, 2400);
  };

  const handleUpdateQuantity = (itemId, quantity) => {
    if (quantity <= 0) {
      handleRemoveFromCart(itemId);
      return;
    }
    setCart((prevCart) =>
      prevCart.map((item) => (item.id === itemId ? { ...item, quantity } : item))
    );
  };

  const handleRemoveFromCart = (itemId) => {
    setCart((prevCart) => prevCart.filter((item) => item.id !== itemId));
  };

  const handleClearCart = () => {
    setCart([]);
  };

  // Playground operations
  const handlePlaygroundAdd = (product) => {
    const newSticker = {
      id: Date.now() + Math.random(), // Unique instance id
      productId: product.id,
      name: product.name,
      image: product.image,
      price: product.price,
      x: 40 + Math.random() * 20, // Spawn near center
      y: 40 + Math.random() * 20,
      rotation: Math.floor(Math.random() * 40 - 20), // Slight angle
      scale: 1.0
    };
    setPlaygroundStickers((prev) => [...prev, newSticker]);
    
    // Smooth scroll to playground
    document.getElementById('playground-section')?.scrollIntoView({ behavior: 'smooth' });
  };

  const handleRemoveSticker = (stickerId) => {
    setPlaygroundStickers((prev) => prev.filter((s) => s.id !== stickerId));
  };

  const handleUpdateSticker = (stickerId, updates) => {
    setPlaygroundStickers((prev) =>
      prev.map((s) => (s.id === stickerId ? { ...s, ...updates } : s))
    );
  };

  const handleClearPlayground = () => {
    setPlaygroundStickers([]);
  };

  const handleAddAllPlaygroundToCart = () => {
    playgroundStickers.forEach((sticker) => {
      // Find matching base product
      const baseProduct = products.find((p) => p.id === sticker.productId);
      if (baseProduct) {
        handleAddToCart(baseProduct);
      }
    });
    handleClearPlayground();
  };

  // Reset pagination whenever filters or search change
  useEffect(() => {
    setVisibleCount(16);
  }, [searchTerm, selectedCategory]);

  // Normalized multi-word + hyphen-tolerant search matcher
  const matchesProductQuery = (product, rawQuery) => {
    const q = (rawQuery || '').trim().toLowerCase();
    if (!q) return true;

    const categoryLabels = {
      tech: 'tech dev coding developer gaming',
      anime: 'anime waifu manga cartoon',
      meme: 'pop memes funny quote quotes',
      skins: 'laptop skins aesthetic streetwear art',
      bumper: 'reflective bumper car bike racing'
    };

    const rawHaystack = [
      product.name,
      product.description,
      product.category,
      categoryLabels[product.category],
      product.badge
    ]
      .filter(Boolean)
      .join(' ')
      .toLowerCase();

    const spacedHaystack = rawHaystack.replace(/[-_]+/g, ' ');
    const compactHaystack = rawHaystack.replace(/[^a-z0-9]+/g, '');
    const tokens = q.split(/\s+/).filter(Boolean);

    return tokens.every((token) => {
      const compactToken = token.replace(/[^a-z0-9]+/g, '');
      return (
        rawHaystack.includes(token) ||
        spacedHaystack.includes(token) ||
        (compactToken.length > 0 && compactHaystack.includes(compactToken))
      );
    });
  };

  const searchResults = useMemo(() => {
    if (!searchTerm.trim()) return [];
    return products.filter((product) => matchesProductQuery(product, searchTerm));
  }, [products, searchTerm]);

  // Filtered product listing (memoized)
  const filteredProducts = useMemo(() => {
    const q = searchTerm.trim();
    return products.filter((product) => {
      const matchesCategory = selectedCategory === 'all' || product.category === selectedCategory;
      if (!matchesCategory) return false;
      if (!q) return true;
      return matchesProductQuery(product, q);
    });
  }, [products, searchTerm, selectedCategory]);

  const handleSearchChange = (value) => {
    setSearchTerm(value);
    if (value.trim() && selectedCategory !== 'all') {
      setSelectedCategory('all');
    }
  };

  const displayedProducts = useMemo(
    () => filteredProducts.slice(0, visibleCount),
    [filteredProducts, visibleCount]
  );
  const hasMoreProducts = visibleCount < filteredProducts.length;

  // Navigation scroll assists
  const scrollToSection = (id) => {
    document.getElementById(id)?.scrollIntoView({ behavior: 'smooth' });
  };

  const handleNewsletterSubmit = async (e) => {
    e.preventDefault();
    const cleanEmail = newsletterEmail.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      setNewsletterStatus('Enter a valid email address.');
      return;
    }

    try {
      const existing = JSON.parse(localStorage.getItem('kenyak_subscribers') || '[]');
      if (!existing.includes(cleanEmail)) {
        localStorage.setItem('kenyak_subscribers', JSON.stringify([...existing, cleanEmail]));
      }
      const [{ db, isFirebaseConfigured }, { doc, setDoc }] = await Promise.all([
        import('./firebase'),
        import('firebase/firestore')
      ]);
      if (isFirebaseConfigured && db) {
        const subId = cleanEmail.replace(/[^a-z0-9]/g, '_');
        await setDoc(doc(db, 'subscribers', subId), {
          email: cleanEmail,
          joinedAt: new Date().toISOString()
        });
      }
    } catch { /* local fallback already persisted */ }

    setNewsletterEmail('');
    setNewsletterStatus('Subscribed! Drop alerts unlocked.');
  };

  return (
    <div style={{ minHeight: '100vh', display: 'flex', flexDirection: 'column', justifyContent: 'space-between' }}>
      {/* Header */}
      <Navbar
        searchTerm={searchTerm}
        setSearchTerm={handleSearchChange}
        searchResults={searchResults}
        onSelectProduct={setSelectedProduct}
        onAddToCart={handleAddToCart}
        onSearchSubmit={() => scrollToSection('shop-section')}
        onCartClick={() => setIsCartOpen(true)}
        cartCount={cart.reduce((sum, item) => sum + item.quantity, 0)}
        onLogoClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
      />

      {/* Hero Auto-Scrolling Lookbook */}
      <Hero
        onShopNow={() => scrollToSection('shop-section')}
        marqueeText={siteSettings.marqueeText}
        slides={heroSlides}
        heroOverlayOpacity={siteSettings.heroOverlayOpacity}
      />

      {/* 1. HOT ITEMS / TRENDING DROPS */}
      <section id="hot-items-section" className="hot-items-section" style={{ scrollMarginTop: '80px' }}>
        <div className="container">
          <div className="section-header-row">
            <div className="section-title-wrapper">
              <span className="section-badge-hot">
                <Flame size={14} /> TRENDING RIGHT NOW
              </span>
              <h2>{siteSettings.hotSectionTitle || 'Hot Drops & Viral Picks'}</h2>
              <p>{siteSettings.hotSectionSubtitle || 'High-voltage drops, viral holographic designs & fastest-selling vinyl stickers generating heat.'}</p>
            </div>
            <button 
              onClick={() => { setSelectedCategory('all'); scrollToSection('shop-section'); }}
              className="section-view-all-btn section-view-all-btn-hot"
            >
              Browse All ({products.length}) <ArrowRight size={14} />
            </button>
          </div>

          <div className="products-grid hot-items-grid">
            {hotProducts.map((product, index) => (
              <ProductCard
                key={`hot-${product.id}`}
                product={product}
                priority={index < 4}
                onAddToCart={handleAddToCart}
                onSelectProduct={setSelectedProduct}
              />
            ))}
          </div>
        </div>
      </section>

      {/* 2. EXPLORE CATEGORIES (ROUNDED STORY RING ORBS - AUTO SCROLLING) */}
      <section id="categories-section" className="categories-story-section" style={{ scrollMarginTop: '80px' }}>
        <div className="container">
          <div className="section-header-row" style={{ marginBottom: '20px' }}>
            <div className="section-title-wrapper">
              <span className="section-badge-purple">
                <Sparkles size={14} /> CURATED DROPS
              </span>
              <h2>{siteSettings.categoriesSectionTitle || 'Explore Collections'}</h2>
              <p>{siteSettings.categoriesSectionSubtitle || 'Tap a universe to explore handpicked decals engineered for your laptops, bottles & rigs.'}</p>
            </div>
          </div>
        </div>

        {/* Interactive & Auto-Scrolling Category Orbs Scroller */}
        <div className="story-orbs-scroll-wrapper">
          {/* Desktop Navigation Arrows */}
          <button
            type="button"
            className="story-orb-nav-btn prev"
            onClick={() => handleManualScroll('left')}
            aria-label="Scroll categories left"
          >
            <ChevronLeft size={20} />
          </button>

          <div
            ref={categoryScrollRef}
            className="story-orbs-scroll-container"
            onMouseDown={handleMouseDown}
            onMouseMove={handleMouseMove}
            onMouseUp={handleMouseUp}
            onMouseLeave={handleMouseUp}
          >
            <div className="story-orbs-track">
              {[...categoryCards, ...categoryCards, ...categoryCards].map((cat, idx) => {
                const count = categoryCounts[cat.id] || 0;
                const isActive = selectedCategory === cat.id;

                return (
                  <button
                    key={`${cat.id}-${idx}`}
                    type="button"
                    onClick={() => {
                      if (isDraggingRef.current) return;
                      handleCategoryCardClick(cat.id);
                    }}
                    className={`story-orb-card ${isActive ? 'active' : ''}`}
                    style={{ 
                      '--orb-accent': cat.accentColor 
                    }}
                    title={`View ${cat.title} collection`}
                  >
                    {/* Outer Refined Ring Bezel */}
                    <div className="story-ring-outer">
                      <div className="story-ring-border">
                        <div className="story-orb-inner">
                          <img 
                            src={cat.previewImage} 
                            alt={cat.title} 
                            width="132"
                            height="132"
                            className="story-sticker-img" 
                            loading="lazy"
                            decoding="async"
                            draggable={false}
                          />
                        </div>
                      </div>
                    </div>

                    {/* Category Details Underneath */}
                    <div className="story-orb-meta">
                      <span className="story-orb-title">{cat.title}</span>
                      <span className="story-orb-count-pill">{count} Decals</span>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          <button
            type="button"
            className="story-orb-nav-btn next"
            onClick={() => handleManualScroll('right')}
            aria-label="Scroll categories right"
          >
            <ChevronRight size={20} />
          </button>
        </div>
      </section>

      {/* 3. BEST SELLERS / THE HALL OF FAME (VIP VAULT POD) */}
      <section id="top-sellers-section" className="bestsellers-section" style={{ scrollMarginTop: '80px' }}>
        <div className="container">
          
          {/* Standalone VIP Vault Showcase Card */}
          <div className="bestseller-vault-card">
            
            {/* Ambient Gold Radial Flare */}
            <div className="vault-glow-accent"></div>

            {/* Vault Card Header */}
            <div className="vault-header">
              <div className="vault-title-group">
                <span className="section-badge-gold">
                  <Crown size={14} /> OFFICIAL LEADERBOARD
                </span>
                <h2>{siteSettings.bestsellerSectionTitle || 'The Hall of Fame'}</h2>
              </div>

              <button 
                onClick={() => { setSelectedCategory('all'); scrollToSection('shop-section'); }}
                className="section-view-all-btn"
              >
                Browse All ({products.length}) <ArrowRight size={14} />
              </button>
            </div>

            {/* Vault Products Grid with Rank Badges */}
            <div className="products-grid vault-products-grid">
              {topSellers.map((product, index) => (
                <ProductCard
                  key={`bestseller-${product.id}`}
                  product={product}
                  rank={index + 1}
                  onAddToCart={handleAddToCart}
                  onSelectProduct={setSelectedProduct}
                />
              ))}
            </div>

          </div>

        </div>
      </section>

      {/* Catalog Filters & Product Grid */}
      <section id="shop-section" className="catalog-section" style={{ scrollMarginTop: '80px', flex: '1' }}>
        <div className="container">
          
          <div className="catalog-header-row">
            <div className="catalog-title-wrapper">
              <span>🔥 THE STICKER LAB</span>
              <h2>Browse our catalog</h2>
            </div>

            {/* Category pills filter */}
            <div className="category-tabs">
              {categories.map((cat) => (
                <button
                  key={cat.id}
                  onClick={() => setSelectedCategory(cat.id)}
                  className={`category-pill ${selectedCategory === cat.id ? 'active' : ''}`}
                >
                  {cat.label}
                </button>
              ))}
            </div>
          </div>

          {searchTerm.trim() && (
            <div className="catalog-search-banner">
              <span>
                Showing <strong>{filteredProducts.length}</strong> result{filteredProducts.length === 1 ? '' : 's'} for &ldquo;{searchTerm.trim()}&rdquo;
              </span>
              <button
                type="button"
                onClick={() => setSearchTerm('')}
                className="catalog-search-clear-btn"
              >
                Clear Search
              </button>
            </div>
          )}

          {/* Grid display */}
          {filteredProducts.length === 0 ? (
            <div className="empty-catalog-state">
              <p>No stickers matched your search</p>
              <button
                onClick={() => { setSearchTerm(''); setSelectedCategory('all'); }}
                className="btn-neon-yellow"
                style={{ fontSize: '0.75rem', padding: '8px 16px', marginTop: '16px' }}
              >
                Reset Filters
              </button>
            </div>
          ) : (
            <>
              <div className="products-grid">
                {displayedProducts.map((product) => (
                  <ProductCard
                    key={product.id}
                    product={product}
                    onAddToCart={handleAddToCart}
                    onSelectProduct={setSelectedProduct}
                  />
                ))}
              </div>

              {/* Load More Pagination Bar */}
              <div className="catalog-pagination-bar">
                <span className="catalog-pagination-meta">
                  Showing <strong>{displayedProducts.length}</strong> of <strong>{filteredProducts.length}</strong> stickers
                </span>

                {hasMoreProducts && (
                  <div className="catalog-pagination-actions">
                    <button
                      type="button"
                      onClick={() => setVisibleCount((prev) => prev + 24)}
                      className="btn-bw-primary"
                    >
                      Load More Stickers (+{Math.min(24, filteredProducts.length - visibleCount)})
                    </button>
                    <button
                      type="button"
                      onClick={() => setVisibleCount(filteredProducts.length)}
                      className="btn-bw-secondary"
                    >
                      Show All ({filteredProducts.length})
                    </button>
                  </div>
                )}
              </div>
            </>
          )}

        </div>
      </section>

      {/* Non-intrusive Add-to-Bag Pill Toast */}
      {addedToast && (
        <div className="cart-added-toast" role="status" aria-live="polite">
          <span className="cart-added-toast-icon">
            <Check size={13} strokeWidth={3} />
          </span>
          <span className="cart-added-toast-text">
            Added {addedToast.qty > 1 ? `${addedToast.qty}× ` : ''}
            <strong>{addedToast.name}</strong>
          </span>
          <button
            type="button"
            onClick={() => {
              setAddedToast(null);
              setIsCartOpen(true);
            }}
            className="cart-added-toast-btn"
          >
            View Bag
          </button>
        </div>
      )}

      {/* Lazy-Loaded Modals & Admin Portal (Code-split out of initial bundle) */}
      <Suspense fallback={null}>
        {isCartOpen && (
          <CartDrawer
            isOpen={isCartOpen}
            onClose={() => setIsCartOpen(false)}
            cart={resolvedCart}
            onUpdateQuantity={handleUpdateQuantity}
            onRemoveFromCart={handleRemoveFromCart}
            onAddToCart={handleAddToCart}
            freeShippingThreshold={siteSettings.freeShippingThreshold}
            mysteryStickerPrice={siteSettings.mysteryStickerPrice}
            mysteryDecalPrice={siteSettings.mysteryDecalPrice}
            onCheckout={() => {
              setIsCartOpen(false);
              setIsCheckoutOpen(true);
            }}
          />
        )}

        {isCheckoutOpen && (
          <CheckoutModal
            isOpen={isCheckoutOpen}
            onClose={() => setIsCheckoutOpen(false)}
            cart={resolvedCart}
            onClearCart={handleClearCart}
            freeShippingThreshold={siteSettings.freeShippingThreshold}
          />
        )}

        {selectedProduct && (
          <ProductDetailModal
            product={selectedProduct}
            allProducts={products}
            onClose={() => setSelectedProduct(null)}
            onAddToCart={handleAddToCart}
            onSelectProduct={setSelectedProduct}
            onViewAll={() => {
              setSelectedProduct(null);
              setSelectedCategory('all');
              setSearchTerm('');
              setTimeout(() => scrollToSection('shop-section'), 80);
            }}
          />
        )}

        {isAdminOpen && (
          <AdminPortal
            isOpen={isAdminOpen}
            onClose={() => setIsAdminOpen(false)}
            localProducts={products}
            setLocalProducts={setProducts}
            siteSettings={siteSettings}
            setSiteSettings={setSiteSettings}
            heroSlides={heroSlides}
            setHeroSlides={setHeroSlides}
          />
        )}
      </Suspense>

      {/* Streetwear Footer */}
      <footer className="footer">
        <div className="container footer-grid">
          
          {/* Logo & Description */}
          <div className="footer-column">
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '8px' }}>
              <Logo style={{ height: '48px' }} />
              <span className="footer-logo" style={{ marginBottom: 0 }}>
                KENYAK<span>.</span>
              </span>
            </div>
            <p className="footer-description">
              India's underground hub for premium self-expression. Compiling die-cut vinyl waterproof stickers for coders, gamers, anime stans, and pop culture rebels. 
            </p>
            <div className="social-links">
              <a
                href={`https://wa.me/919292172862?text=${encodeURIComponent('Hi KENYAK! I want to follow your latest sticker drops.')}`}
                target="_blank"
                rel="noreferrer"
                className="social-link"
                aria-label="Instagram & Drops Updates"
              >
                <Instagram size={18} />
              </a>
              <a
                href={`https://wa.me/919292172862?text=${encodeURIComponent('Hi KENYAK! Sharing feedback from your store.')}`}
                target="_blank"
                rel="noreferrer"
                className="social-link"
                aria-label="Community Updates"
              >
                <Twitter size={18} />
              </a>
            </div>
          </div>

          {/* Quick Links */}
          <div className="footer-column">
            <h4 className="footer-col-title">Quick Navigation</h4>
            <ul className="footer-links-list">
              <li><button onClick={() => scrollToSection('hot-items-section')}>🔥 Hot Drops</button></li>
              <li><button onClick={() => scrollToSection('categories-section')}>Explore Collections</button></li>
              <li><button onClick={() => scrollToSection('top-sellers-section')}>The Hall of Fame</button></li>
              <li><button onClick={() => scrollToSection('shop-section')}>Shop All Stickers</button></li>
              <li>
                <a
                  href={`https://wa.me/919292172862?text=${encodeURIComponent('Hi KENYAK Support, I need help with support or returns.')}`}
                  target="_blank"
                  rel="noreferrer"
                >
                  Support &amp; Returns
                </a>
              </li>
              <li>
                <a
                  href={`https://wa.me/919292172862?text=${encodeURIComponent('Hi KENYAK, I would like to track my sticker order.')}`}
                  target="_blank"
                  rel="noreferrer"
                >
                  Order Tracking
                </a>
              </li>
            </ul>
          </div>

          {/* Contact Details */}
          <div className="footer-column">
            <h4 className="footer-col-title">Contact & Support</h4>
            <ul className="footer-links-list">
              <li className="footer-contact-item"><Mail size={14} style={{ color: 'var(--neon-yellow)' }} /> {siteSettings.contactEmail}</li>
              <li className="footer-contact-item"><Phone size={14} style={{ color: 'var(--neon-purple)' }} /> {siteSettings.contactPhone}</li>
              <li className="footer-contact-item">
                {siteSettings.contactAddress}
              </li>
            </ul>
          </div>

          {/* Newsletter signup */}
          <div className="footer-column">
            <h4 className="footer-col-title">Join the Sticker Cult</h4>
            <p className="footer-newsletter-sub">
              Subscribe to get alerts on new drops, holographic editions, and exclusive coupon codes.
            </p>
            <form onSubmit={handleNewsletterSubmit} className="newsletter-form">
              <input
                type="email"
                value={newsletterEmail}
                onChange={(e) => {
                  setNewsletterEmail(e.target.value);
                  if (newsletterStatus) setNewsletterStatus('');
                }}
                placeholder="git-hacker@email.com"
                aria-label="Email for newsletter"
              />
              <button type="submit" className="newsletter-submit-btn">
                JOIN
              </button>
            </form>
            {newsletterStatus && (
              <p style={{ fontSize: '0.75rem', fontWeight: 700, marginTop: '6px', color: '#000000' }}>
                {newsletterStatus}
              </p>
            )}
          </div>

        </div>

        <div className="container footer-bottom">
          <span 
            onClick={handleFooterClick} 
            style={{ cursor: 'pointer', userSelect: 'none' }}
          >
            &copy; {new Date().getFullYear()} KENYAK. Designed & manufactured in Mumbai, India.
          </span>
          <div className="footer-bottom-links">
            <button
              type="button"
              onClick={() => setLegalDialog('privacy')}
              style={{ background: 'none', border: 'none', color: 'inherit', font: 'inherit', cursor: 'pointer' }}
            >
              Privacy Policy
            </button>
            <button
              type="button"
              onClick={() => setLegalDialog('terms')}
              style={{ background: 'none', border: 'none', color: 'inherit', font: 'inherit', cursor: 'pointer' }}
            >
              Terms of Use
            </button>
          </div>
        </div>
      </footer>

      {legalDialog && (
        <div className="modal-backdrop" onClick={() => setLegalDialog(null)}>
          <div className="modal-content" onClick={(e) => e.stopPropagation()} style={{ maxWidth: '460px' }}>
            <div className="modal-header">
              <h2>{legalDialog === 'privacy' ? 'Privacy Policy' : 'Terms of Use'}</h2>
              <button type="button" onClick={() => setLegalDialog(null)} className="modal-close-btn" aria-label="Close">
                ×
              </button>
            </div>
            <div className="modal-body" style={{ fontSize: '0.85rem', lineHeight: 1.55, color: '#3f3f46' }}>
              {legalDialog === 'privacy' ? (
                <p>
                  KENYAK only collects the delivery details (name, phone number, shipping address, and pincode) needed to fulfill and track your sticker orders via Razorpay or WhatsApp. Contact {siteSettings.contactEmail} for any data removal requests.
                </p>
              ) : (
                <p>
                  All waterproof vinyl decals are printed to order and inspected before dispatch. Orders paid online via Razorpay are verified server-side before fulfillment. Need a replacement for damaged mail? Message us on WhatsApp at {siteSettings.contactPhone}.
                </p>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
