import React, { useState, useEffect, useRef } from 'react';
import {
  X, Lock, Unlock, LogOut, Plus, Edit2, Trash2, Copy, Save,
  Upload, Search, Database, CloudLightning, Package,
  ShoppingCart, Layers, Settings, Check, AlertCircle,
  Download, RefreshCw, Flame, Crown, Film, Image as ImageIcon,
  Phone, MapPin, Truck, Sliders, HardDrive, IndianRupee
} from 'lucide-react';
import { db, isFirebaseConfigured } from '../firebase';
import { collection, doc, setDoc, updateDoc, deleteDoc, getDocs, onSnapshot, writeBatch } from 'firebase/firestore';
import { PRODUCTS } from '../data/products';
import { uploadMediaAsset, checkR2Status } from '../utils/r2Upload';

const STOCK_HERO_VIDEOS = [
  {
    label: 'Hero Drop Clip #1 (Default)',
    url: '/vedios/WhatsApp Video 2026-07-13 at 9.11.02 PM.mp4'
  },
  {
    label: 'Hero Drop Clip #2',
    url: '/vedios/WhatsApp Video 2026-07-13 at 9.11.03 PM.mp4'
  }
];

export default function AdminPortal({ isOpen, onClose, localProducts, setLocalProducts, siteSettings, setSiteSettings }) {
  // Session Authentication
  const [password, setPassword] = useState('');
  const [isAuthorized, setIsAuthorized] = useState(() => {
    return sessionStorage.getItem('kenyak_admin_auth') === 'true';
  });
  const [errorMsg, setErrorMsg] = useState('');

  // Navigation Tabs: 'products' | 'orders' | 'hero' | 'sections' | 'pricing' | 'cloud'
  const [activeTab, setActiveTab] = useState('products');

  // Toast notifications
  const [toast, setToast] = useState(null);
  const showToast = (message, type = 'success') => {
    setToast({ message, type });
    setTimeout(() => setToast(null), 3500);
  };

  // Product Catalog Filter & Search States
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all'); // 'all', 'bestseller', 'hot'

  // Product Add / Edit States
  const [editingProduct, setEditingProduct] = useState(null);
  const [uploading, setUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [productForm, setProductForm] = useState({
    id: '',
    name: '',
    price: 39,
    compareAtPrice: 79,
    category: 'tech',
    isBestSeller: false,
    rating: 4.9,
    reviewCount: 45,
    badge: '',
    badgeColor: 'yellow',
    image: '',
    description: '',
    featuresText: '100% Waterproof Vinyl\nScratch & UV Resistant\nResidue-free removal'
  });

  // Orders State & Search
  const [orders, setOrders] = useState(() => {
    const saved = localStorage.getItem('kenyak_orders');
    return saved ? JSON.parse(saved) : [];
  });
  const [orderStatusFilter, setOrderStatusFilter] = useState('all');
  const [orderSearch, setOrderSearch] = useState('');

  // Hero Media Form State
  const [heroForm, setHeroForm] = useState({
    heroMediaType: 'video',
    heroVideoUrl: STOCK_HERO_VIDEOS[0].url,
    heroImageUrl: '',
    heroOverlayOpacity: 0.15
  });
  const [heroUploading, setHeroUploading] = useState(false);
  const [heroUploadProgress, setHeroUploadProgress] = useState(0);

  // Copy & Storefront Settings Form
  const [settingsForm, setSettingsForm] = useState({
    heroTitle: '',
    heroSubtitle: '',
    marqueeTextCsv: '',
    contactEmail: '',
    contactPhone: '',
    contactAddress: '',
    freeShippingThreshold: 199,
    mysteryStickerPrice: 19,
    mysteryDecalPrice: 25,
    hotSectionTitle: '',
    hotSectionSubtitle: '',
    bestsellerSectionTitle: '',
    bestsellerSectionSubtitle: '',
    categoriesSectionTitle: '',
    categoriesSectionSubtitle: ''
  });

  // Cloud & R2 Diagnostics State
  const [r2Status, setR2Status] = useState({ checked: false, configured: false, missing: [], bucket: null, publicUrl: null });
  const [firestoreCheck, setFirestoreCheck] = useState({ ok: isFirebaseConfigured, message: isFirebaseConfigured ? 'Connected' : 'Not configured' });
  const [syncLogs, setSyncLogs] = useState([]);

  const fileInputRef = useRef(null);
  const heroFileInputRef = useRef(null);
  const jsonImportRef = useRef(null);

  // Available stock sticker images
  const stickerImages = Array.from(new Set(PRODUCTS.map(p => p.image.replace('/stickers/', ''))));

  // Sync forms when modal opens or siteSettings update
  useEffect(() => {
    if (isOpen) {
      setHeroForm({
        heroMediaType: siteSettings.heroMediaType || 'video',
        heroVideoUrl: siteSettings.heroVideoUrl || STOCK_HERO_VIDEOS[0].url,
        heroImageUrl: siteSettings.heroImageUrl || '',
        heroOverlayOpacity: siteSettings.heroOverlayOpacity ?? 0.15
      });
      setSettingsForm({
        heroTitle: siteSettings.heroTitle || '',
        heroSubtitle: siteSettings.heroSubtitle || '',
        marqueeTextCsv: (siteSettings.marqueeText || []).join(', '),
        contactEmail: siteSettings.contactEmail || '',
        contactPhone: siteSettings.contactPhone || '',
        contactAddress: siteSettings.contactAddress || '',
        freeShippingThreshold: siteSettings.freeShippingThreshold || 199,
        mysteryStickerPrice: siteSettings.mysteryStickerPrice || 19,
        mysteryDecalPrice: siteSettings.mysteryDecalPrice || 25,
        hotSectionTitle: siteSettings.hotSectionTitle || 'Hot Drops & Viral Picks',
        hotSectionSubtitle: siteSettings.hotSectionSubtitle || 'High-voltage drops, viral holographic designs & fastest-selling vinyl stickers generating heat.',
        bestsellerSectionTitle: siteSettings.bestsellerSectionTitle || 'The Hall of Fame',
        bestsellerSectionSubtitle: siteSettings.bestsellerSectionSubtitle || 'Our top-rated, battle-tested waterproof vinyl stickers loved by 1,000+ creators.',
        categoriesSectionTitle: siteSettings.categoriesSectionTitle || 'Explore Collections',
        categoriesSectionSubtitle: siteSettings.categoriesSectionSubtitle || 'Tap a universe to explore handpicked decals engineered for your laptops, bottles & rigs.'
      });
      runDiagnostics();
    }
  }, [isOpen, siteSettings]);

  // Real-time Orders sync from Firestore + LocalStorage merge
  useEffect(() => {
    if (!isOpen || !isAuthorized) return;

    const local = JSON.parse(localStorage.getItem('kenyak_orders') || '[]');
    if (!isFirebaseConfigured || !db) {
      setOrders(local);
      return;
    }

    const unsubscribeOrders = onSnapshot(
      collection(db, 'orders'),
      (snap) => {
        const cloudOrders = snap.docs.map(d => ({ id: d.id, ...d.data() }));
        const currentLocal = JSON.parse(localStorage.getItem('kenyak_orders') || '[]');
        const map = new Map();
        currentLocal.forEach(o => map.set(o.id, o));
        cloudOrders.forEach(o => map.set(o.id, o));
        const merged = Array.from(map.values()).sort(
          (a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0)
        );
        setOrders(merged);
        localStorage.setItem('kenyak_orders', JSON.stringify(merged));
        setFirestoreCheck({ ok: true, message: 'Live Firestore sync active' });
      },
      (err) => {
        console.warn('Firestore orders listener warning:', err);
        setOrders(local);
        setFirestoreCheck({ ok: false, message: err.message });
      }
    );

    const handleLocalOrderEvent = () => {
      const latest = JSON.parse(localStorage.getItem('kenyak_orders') || '[]');
      setOrders(latest);
    };
    window.addEventListener('kenyak_order_placed', handleLocalOrderEvent);

    return () => {
      unsubscribeOrders();
      window.removeEventListener('kenyak_order_placed', handleLocalOrderEvent);
    };
  }, [isOpen, isAuthorized]);

  const runDiagnostics = async () => {
    const r2 = await checkR2Status();
    setR2Status({ checked: true, ...r2 });

    if (isFirebaseConfigured && db) {
      try {
        await getDocs(collection(db, 'products'));
        setFirestoreCheck({ ok: true, message: 'Connected & readable' });
      } catch (err) {
        setFirestoreCheck({ ok: false, message: err.message });
      }
    }
  };

  if (!isOpen) return null;

  // Authentication Handlers
  const handleLogin = (e) => {
    e.preventDefault();
    if (password === 'admin123') {
      setIsAuthorized(true);
      sessionStorage.setItem('kenyak_admin_auth', 'true');
      setErrorMsg('');
      showToast('Dashboard Unlocked!');
    } else {
      setErrorMsg('Invalid admin password. Default is: admin123');
    }
  };

  const handleLogout = () => {
    setIsAuthorized(false);
    sessionStorage.removeItem('kenyak_admin_auth');
    setPassword('');
    showToast('Logged out of Admin Portal', 'info');
  };

  // Sticker Image Upload (R2 first -> compressed Canvas fallback)
  const handleImageFile = async (file) => {
    if (!file) return;
    setUploading(true);
    setUploadProgress(10);
    try {
      const result = await uploadMediaAsset(file, 'stickers', setUploadProgress);
      setProductForm(prev => ({ ...prev, image: result.url }));
      showToast(result.message, result.storage === 'r2' ? 'success' : 'info');
    } catch (err) {
      showToast(err.message || 'Image upload failed', 'error');
    } finally {
      setUploading(false);
      setTimeout(() => setUploadProgress(0), 600);
    }
  };

  // Hero Media Upload (Video / Image -> R2 first, Canvas fallback for images)
  const handleHeroFileUpload = async (file) => {
    if (!file) return;
    const isVideo = file.type.startsWith('video/');
    setHeroUploading(true);
    setHeroUploadProgress(10);
    try {
      const result = await uploadMediaAsset(file, 'hero', setHeroUploadProgress);
      if (isVideo) {
        setHeroForm(prev => ({
          ...prev,
          heroMediaType: 'video',
          heroVideoUrl: result.url
        }));
      } else {
        setHeroForm(prev => ({
          ...prev,
          heroMediaType: 'image',
          heroImageUrl: result.url
        }));
      }
      showToast(result.message, result.storage === 'r2' ? 'success' : 'info');
    } catch (err) {
      showToast(err.message || 'Hero upload failed', 'error');
    } finally {
      setHeroUploading(false);
      setTimeout(() => setHeroUploadProgress(0), 600);
    }
  };

  // Product CRUD
  const handleEditClick = (product) => {
    setEditingProduct(product);
    setProductForm({
      id: product.id,
      name: product.name,
      price: product.price,
      compareAtPrice: product.compareAtPrice || product.price * 2,
      category: product.category,
      isBestSeller: !!product.isBestSeller,
      rating: product.rating || 4.9,
      reviewCount: product.reviewCount || 25,
      badge: product.badge || '',
      badgeColor: product.badgeColor || 'yellow',
      image: product.image,
      description: product.description || '',
      featuresText: (product.features || []).join('\n')
    });
  };

  const handleAddClick = () => {
    setEditingProduct({ id: '' });
    setProductForm({
      id: '',
      name: '',
      price: 39,
      compareAtPrice: 79,
      category: 'tech',
      isBestSeller: false,
      rating: 4.9,
      reviewCount: 30,
      badge: 'NEW',
      badgeColor: 'yellow',
      image: '/stickers/' + (stickerImages[0] || 'WhatsApp Image 2026-07-13 at 3.25.11 PM (1).jpeg'),
      description: 'Ultra-durable die-cut vinyl waterproof sticker.',
      featuresText: '100% Waterproof Vinyl\nScratch & UV Resistant\nResidue-free removal'
    });
  };

  const handleSaveProduct = async (e) => {
    e.preventDefault();
    if (!productForm.name || !productForm.price) {
      showToast('Please provide a sticker name and price.', 'error');
      return;
    }

    const features = productForm.featuresText
      .split('\n')
      .map(f => f.trim())
      .filter(f => f.length > 0);

    const formattedProduct = {
      name: productForm.name.trim(),
      price: Number(productForm.price),
      compareAtPrice: Number(productForm.compareAtPrice) || Number(productForm.price) * 2,
      category: productForm.category,
      isBestSeller: !!productForm.isBestSeller,
      rating: Number(productForm.rating) || 4.9,
      reviewCount: Number(productForm.reviewCount) || 15,
      badge: productForm.badge.trim(),
      badgeColor: productForm.badgeColor || 'yellow',
      image: productForm.image.trim(),
      description: productForm.description.trim(),
      features
    };

    const targetId = editingProduct && editingProduct.id ? editingProduct.id : Date.now();

    if (isFirebaseConfigured && db) {
      try {
        await setDoc(doc(db, 'products', String(targetId)), { ...formattedProduct, id: targetId });
      } catch (err) {
        showToast('Firestore error: ' + err.message, 'error');
        return;
      }
    }

    if (editingProduct && editingProduct.id) {
      setLocalProducts(prev => prev.map(p => (p.id === editingProduct.id ? { ...p, ...formattedProduct } : p)));
      showToast('Sticker saved to database!');
    } else {
      const newProduct = { ...formattedProduct, id: targetId };
      setLocalProducts(prev => [newProduct, ...prev]);
      showToast('New sticker saved to database!');
    }

    setEditingProduct(null);
  };

  const handleDeleteProduct = async (id, name) => {
    if (!confirm(`Are you sure you want to delete "${name}"?`)) return;

    if (isFirebaseConfigured && db) {
      try {
        await deleteDoc(doc(db, 'products', String(id)));
      } catch (err) {
        showToast('Firestore error: ' + err.message, 'error');
        return;
      }
    }

    setLocalProducts(prev => prev.filter(p => p.id !== id));
    showToast(`Deleted "${name}"`, 'info');
  };

  // Quick 1-Click Toggles
  const handleQuickToggleBestseller = async (productId, currentStatus) => {
    const newStatus = !currentStatus;
    if (isFirebaseConfigured && db) {
      try {
        await updateDoc(doc(db, 'products', String(productId)), { isBestSeller: newStatus });
      } catch (e) {
        showToast('Firestore sync warning: ' + e.message, 'error');
      }
    }
    setLocalProducts(prev => prev.map(p => (p.id === productId ? { ...p, isBestSeller: newStatus } : p)));
    showToast(newStatus ? 'Added to Hall of Fame' : 'Removed from Hall of Fame');
  };

  const handleQuickToggleHot = async (productId, currentBadge) => {
    const isCurrentlyHot = ['HOT ITEM', 'TRENDING', 'NEW DROP', 'HOLOGRAPHIC', 'LIMITED'].includes(currentBadge);
    const newBadge = isCurrentlyHot ? '' : 'HOT ITEM';
    const newColor = isCurrentlyHot ? '' : 'yellow';
    if (isFirebaseConfigured && db) {
      try {
        await updateDoc(doc(db, 'products', String(productId)), { badge: newBadge, badgeColor: newColor });
      } catch (e) {
        showToast('Firestore sync warning: ' + e.message, 'error');
      }
    }
    setLocalProducts(prev => prev.map(p => (p.id === productId ? { ...p, badge: newBadge, badgeColor: newColor } : p)));
    showToast(!isCurrentlyHot ? 'Featured in Hot Drops' : 'Removed from Hot Drops');
  };

  const handleDuplicateProduct = async (product) => {
    const newId = Date.now();
    const cloned = {
      ...product,
      id: newId,
      name: `${product.name} (Copy)`
    };

    if (isFirebaseConfigured && db) {
      try {
        await setDoc(doc(db, 'products', String(newId)), cloned);
      } catch (e) {
        showToast('Firestore clone warning: ' + e.message, 'error');
      }
    }

    setLocalProducts(prev => [cloned, ...prev]);
    showToast('Sticker duplicated!');
  };

  // Order Management Handlers
  const handleUpdateOrderStatus = async (orderId, newStatus) => {
    const updated = orders.map(o => (o.id === orderId ? { ...o, status: newStatus } : o));
    setOrders(updated);
    localStorage.setItem('kenyak_orders', JSON.stringify(updated));

    if (isFirebaseConfigured && db) {
      try {
        await updateDoc(doc(db, 'orders', orderId), { status: newStatus });
      } catch (e) {
        showToast('Firestore update error: ' + e.message, 'error');
      }
    }
    showToast(`Order #${orderId} marked as ${newStatus}`);
  };

  const handleDeleteOrder = async (orderId) => {
    if (!confirm(`Delete order #${orderId}?`)) return;
    const updated = orders.filter(o => o.id !== orderId);
    setOrders(updated);
    localStorage.setItem('kenyak_orders', JSON.stringify(updated));

    if (isFirebaseConfigured && db) {
      try {
        await deleteDoc(doc(db, 'orders', orderId));
      } catch (e) {
        showToast('Firestore delete error: ' + e.message, 'error');
      }
    }
    showToast('Order deleted', 'info');
  };

  const handleCreateDemoOrder = async () => {
    const demoId = `KN-${Math.floor(100000 + Math.random() * 900000)}`;
    const randomProduct = localProducts[Math.floor(Math.random() * localProducts.length)] || PRODUCTS[0];
    const demoOrder = {
      id: demoId,
      createdAt: new Date().toISOString(),
      shipping: {
        name: 'Aarav Sharma',
        phone: '9876543210',
        address: 'Flat 402, Sunshine Heights, Powai',
        city: 'Mumbai',
        pincode: '400076',
        state: ''
      },
      paymentMethod: 'WhatsApp',
      items: [
        {
          id: randomProduct.id,
          name: randomProduct.name,
          price: randomProduct.price,
          quantity: 2,
          image: randomProduct.image,
          category: randomProduct.category
        }
      ],
      subtotal: randomProduct.price * 2,
      shippingFee: 0,
      total: randomProduct.price * 2,
      status: 'Pending'
    };

    const updated = [demoOrder, ...orders];
    setOrders(updated);
    localStorage.setItem('kenyak_orders', JSON.stringify(updated));

    if (isFirebaseConfigured && db) {
      try {
        await setDoc(doc(db, 'orders', demoId), demoOrder);
      } catch (err) {
        console.warn('Firestore demo order write error:', err);
      }
    }
    showToast('Test Order Created & Synced!');
  };

  const handleCopyAddress = (order) => {
    const addr = `${order.shipping?.name || ''}\n${order.shipping?.phone || ''}\n${order.shipping?.address || ''}\n${order.shipping?.city || ''} - ${order.shipping?.pincode || ''}`;
    navigator.clipboard?.writeText(addr);
    showToast('Shipping address copied!');
  };

  // Save Hero Media to Firestore + LocalStorage
  const handleSaveHeroMedia = async (e) => {
    e.preventDefault();
    if (heroForm.heroMediaType === 'video' && !heroForm.heroVideoUrl.trim()) {
      showToast('Please select, upload, or paste a Hero Video URL.', 'error');
      return;
    }
    if (heroForm.heroMediaType === 'image' && !heroForm.heroImageUrl.trim()) {
      showToast('Please upload or paste a Hero Image URL.', 'error');
      return;
    }

    const updatedSettings = {
      ...siteSettings,
      heroMediaType: heroForm.heroMediaType,
      heroVideoUrl: heroForm.heroVideoUrl.trim(),
      heroImageUrl: heroForm.heroImageUrl.trim(),
      heroOverlayOpacity: Number(heroForm.heroOverlayOpacity ?? 0.15)
    };

    if (isFirebaseConfigured && db) {
      try {
        await setDoc(doc(db, 'settings', 'config'), updatedSettings);
      } catch (err) {
        showToast('Firestore error: ' + err.message, 'error');
        return;
      }
    }

    setSiteSettings(updatedSettings);
    localStorage.setItem('kenyak_settings', JSON.stringify(updatedSettings));
    showToast('Hero media saved & published live!');
  };

  // Save Copy & Pricing Settings Handler (preserves hero settings)
  const handleSaveSettings = async (e) => {
    e.preventDefault();
    const marqueeArray = settingsForm.marqueeTextCsv
      .split(',')
      .map(item => item.trim())
      .filter(item => item.length > 0);

    const updatedSettings = {
      ...siteSettings,
      heroTitle: settingsForm.heroTitle,
      heroSubtitle: settingsForm.heroSubtitle,
      marqueeText: marqueeArray,
      contactEmail: settingsForm.contactEmail,
      contactPhone: settingsForm.contactPhone,
      contactAddress: settingsForm.contactAddress,
      freeShippingThreshold: Number(settingsForm.freeShippingThreshold) || 199,
      mysteryStickerPrice: Number(settingsForm.mysteryStickerPrice) || 19,
      mysteryDecalPrice: Number(settingsForm.mysteryDecalPrice) || 25,
      hotSectionTitle: settingsForm.hotSectionTitle,
      hotSectionSubtitle: settingsForm.hotSectionSubtitle,
      bestsellerSectionTitle: settingsForm.bestsellerSectionTitle,
      bestsellerSectionSubtitle: settingsForm.bestsellerSectionSubtitle,
      categoriesSectionTitle: settingsForm.categoriesSectionTitle,
      categoriesSectionSubtitle: settingsForm.categoriesSectionSubtitle
    };

    if (isFirebaseConfigured && db) {
      try {
        await setDoc(doc(db, 'settings', 'config'), updatedSettings);
      } catch (err) {
        showToast('Firestore error: ' + err.message, 'error');
        return;
      }
    }

    setSiteSettings(updatedSettings);
    localStorage.setItem('kenyak_settings', JSON.stringify(updatedSettings));
    showToast('Storefront settings saved to database!');
  };

  // JSON Export / Backup
  const handleExportJSON = () => {
    const exportData = {
      exportedAt: new Date().toISOString(),
      store: 'Kenyak Stickers',
      productsCount: localProducts.length,
      settings: siteSettings,
      products: localProducts,
      orders: orders
    };

    const blob = new Blob([JSON.stringify(exportData, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `kenyak-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    showToast('Catalog backup downloaded!');
  };

  // JSON Import / Restore
  const handleImportJSON = (e) => {
    const file = e.target.files[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = async (evt) => {
      try {
        const data = JSON.parse(evt.target.result);
        if (Array.isArray(data.products) && data.products.length > 0) {
          if (!confirm(`Restore ${data.products.length} products from backup file?`)) return;

          setLocalProducts(data.products);
          localStorage.setItem('kenyak_products', JSON.stringify(data.products));

          if (data.settings) {
            setSiteSettings(prev => ({ ...prev, ...data.settings }));
            localStorage.setItem('kenyak_settings', JSON.stringify(data.settings));
          }

          if (isFirebaseConfigured && db) {
            const batch = writeBatch(db);
            data.products.forEach(p => {
              const docRef = doc(collection(db, 'products'), String(p.id));
              batch.set(docRef, p);
            });
            if (data.settings) {
              batch.set(doc(db, 'settings', 'config'), data.settings);
            }
            await batch.commit();
          }

          showToast('Backup restored & synced!');
        } else {
          showToast('Invalid backup file: missing products array.', 'error');
        }
      } catch (err) {
        showToast('JSON Parse error: ' + err.message, 'error');
      }
    };
    reader.readAsText(file);
  };

  // Reset to Factory Default 54 Stickers
  const handleResetToDefault = async () => {
    if (!confirm('Reset catalog back to the original 54 stock stickers? Custom added stickers will be cleared.')) return;

    setLocalProducts(PRODUCTS);
    localStorage.setItem('kenyak_products', JSON.stringify(PRODUCTS));

    if (isFirebaseConfigured && db) {
      try {
        const batch = writeBatch(db);
        PRODUCTS.forEach(p => {
          const docRef = doc(collection(db, 'products'), String(p.id));
          batch.set(docRef, p);
        });
        await batch.commit();
      } catch (e) {
        showToast('Firestore reset warning: ' + e.message, 'error');
      }
    }

    showToast('Catalog restored to factory defaults (54 stickers)!');
  };

  // Bootstrap Cloud Firestore
  const handleBootstrapFirestore = async () => {
    if (!isFirebaseConfigured || !db) {
      showToast('Firebase is not connected in src/firebase.js.', 'error');
      return;
    }
    if (!confirm('Upload current catalog of products and settings to Firestore?')) return;

    setSyncLogs(prev => [...prev, `[${new Date().toLocaleTimeString()}] Syncing ${localProducts.length} items & settings to Firestore...`]);

    try {
      const batch = writeBatch(db);
      localProducts.forEach(p => {
        const docRef = doc(collection(db, 'products'), String(p.id));
        batch.set(docRef, p);
      });
      batch.set(doc(db, 'settings', 'config'), siteSettings);
      await batch.commit();
      setSyncLogs(prev => [...prev, `[${new Date().toLocaleTimeString()}] ✅ Firestore write successful!`]);
      showToast('Firestore synced cleanly!');
    } catch (err) {
      setSyncLogs(prev => [...prev, `[${new Date().toLocaleTimeString()}] ❌ Error: ${err.message}`]);
      showToast('Firestore sync error: ' + err.message, 'error');
    }
  };

  // Derived Catalog & KPI Metrics
  const filteredProducts = localProducts.filter(product => {
    const matchesSearch =
      product.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
      product.category.toLowerCase().includes(searchTerm.toLowerCase()) ||
      (product.badge || '').toLowerCase().includes(searchTerm.toLowerCase());

    const matchesCategory = selectedCategory === 'all' || product.category === selectedCategory;

    let matchesStatus = true;
    if (statusFilter === 'bestseller') matchesStatus = !!product.isBestSeller;
    if (statusFilter === 'hot') {
      matchesStatus = ['HOT ITEM', 'TRENDING', 'NEW DROP', 'HOLOGRAPHIC', 'LIMITED'].includes(product.badge) || (product.badge && product.badge.toLowerCase().includes('hot'));
    }

    return matchesSearch && matchesCategory && matchesStatus;
  });

  const filteredOrders = orders.filter(order => {
    const matchesStatus = orderStatusFilter === 'all' || order.status === orderStatusFilter;
    const q = orderSearch.trim().toLowerCase();
    if (!q) return matchesStatus;
    const matchesQuery =
      (order.id || '').toLowerCase().includes(q) ||
      (order.shipping?.name || '').toLowerCase().includes(q) ||
      (order.shipping?.phone || '').toLowerCase().includes(q);
    return matchesStatus && matchesQuery;
  });

  const bestSellerCount = localProducts.filter(p => p.isBestSeller).length;
  const hotItemsCount = localProducts.filter(p => ['HOT ITEM', 'TRENDING', 'NEW DROP', 'HOLOGRAPHIC', 'LIMITED'].includes(p.badge)).length;
  const pendingOrdersCount = orders.filter(o => (o.status || 'Pending') === 'Pending').length;
  const totalRevenue = orders
    .filter(o => o.status !== 'Cancelled')
    .reduce((sum, o) => sum + (Number(o.total) || 0), 0);

  return (
    <div className="admin-portal-backdrop" role="dialog" aria-modal="true">
      <div className="admin-portal-modal">
        {/* Toast Alert Banner */}
        {toast && (
          <div className={`admin-toast ${toast.type}`}>
            {toast.type === 'info' || toast.type === 'error' ? <AlertCircle size={16} /> : <Check size={16} />}
            <span>{toast.message}</span>
          </div>
        )}

        {/* Header */}
        <div className="admin-header">
          <div className="admin-header-brand">
            <div className="admin-badge-icon">
              <Database size={18} />
            </div>
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                <h2 className="admin-title">Kenyak Admin Center</h2>
                {isFirebaseConfigured ? (
                  <span className="admin-status-badge cloud">DB: FIRESTORE</span>
                ) : (
                  <span className="admin-status-badge local">LOCAL STORAGE</span>
                )}
                <span className={`admin-status-badge ${r2Status.configured ? 'cloud' : 'local'}`}>
                  {r2Status.configured ? 'R2: CONNECTED' : 'R2: FALLBACK'}
                </span>
              </div>
              <p className="admin-subtitle">Manage stickers, incoming WhatsApp orders, hero media &amp; cloud storage</p>
            </div>
          </div>

          <div className="admin-header-actions">
            {isAuthorized && (
              <button onClick={handleLogout} className="admin-btn-ghost" title="Lock Console">
                <LogOut size={16} /> Logout
              </button>
            )}
            <button onClick={onClose} className="admin-close-btn" aria-label="Close Admin Center">
              <X size={20} />
            </button>
          </div>
        </div>

        {/* Lock Screen if unauthorized */}
        {!isAuthorized ? (
          <div className="admin-lock-screen">
            <div className="admin-lock-card">
              <div className="admin-lock-icon-wrap">
                <Lock size={32} />
              </div>
              <h3>Administrator Sign In</h3>
              <p>Enter the store password to unlock full management controls.</p>

              <form onSubmit={handleLogin}>
                <input
                  type="password"
                  placeholder="Enter admin password (admin123)"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="admin-input-login"
                  autoFocus
                />
                {errorMsg && <div className="admin-login-error">{errorMsg}</div>}
                <button type="submit" className="admin-btn-primary" style={{ width: '100%', marginTop: '12px' }}>
                  <Unlock size={16} /> Unlock Dashboard
                </button>
              </form>
            </div>
          </div>
        ) : (
          /* Main Dashboard Layout */
          <div className="admin-dashboard-container">
            {/* Top At-a-Glance KPI Stats Bar */}
            <div className="admin-kpi-strip">
              <button
                type="button"
                onClick={() => { setActiveTab('orders'); setOrderStatusFilter('Pending'); }}
                className="admin-kpi-card"
              >
                <div className="admin-kpi-top">
                  <span>Orders</span>
                  <ShoppingCart size={14} />
                </div>
                <div className="admin-kpi-val">{orders.length}</div>
                <div className="admin-kpi-sub">
                  {pendingOrdersCount > 0 ? `${pendingOrdersCount} pending action` : 'All caught up'}
                </div>
              </button>

              <button
                type="button"
                onClick={() => { setActiveTab('orders'); setOrderStatusFilter('all'); }}
                className="admin-kpi-card"
              >
                <div className="admin-kpi-top">
                  <span>Revenue</span>
                  <IndianRupee size={14} />
                </div>
                <div className="admin-kpi-val">₹{totalRevenue.toLocaleString('en-IN')}</div>
                <div className="admin-kpi-sub">Excl. cancelled</div>
              </button>

              <button
                type="button"
                onClick={() => { setActiveTab('products'); setEditingProduct(null); }}
                className="admin-kpi-card"
              >
                <div className="admin-kpi-top">
                  <span>Stickers</span>
                  <Package size={14} />
                </div>
                <div className="admin-kpi-val">{localProducts.length}</div>
                <div className="admin-kpi-sub">{bestSellerCount} Bestsellers • {hotItemsCount} Hot</div>
              </button>

              <button
                type="button"
                onClick={() => setActiveTab('cloud')}
                className="admin-kpi-card"
              >
                <div className="admin-kpi-top">
                  <span>DB &amp; R2</span>
                  <HardDrive size={14} />
                </div>
                <div className="admin-kpi-val" style={{ fontSize: '0.95rem' }}>
                  {firestoreCheck.ok ? 'DB Ready' : 'DB Issue'} • {r2Status.configured ? 'R2 Ready' : 'R2 Pending'}
                </div>
                <div className="admin-kpi-sub">Tap for diagnostics</div>
              </button>
            </div>

            {/* Navigation Tabs */}
            <div className="admin-tab-nav">
              <button
                onClick={() => { setActiveTab('products'); setEditingProduct(null); }}
                className={`admin-tab-btn ${activeTab === 'products' ? 'active' : ''}`}
              >
                <Package size={16} />
                <span>Stickers ({localProducts.length})</span>
              </button>

              <button
                onClick={() => { setActiveTab('orders'); setEditingProduct(null); }}
                className={`admin-tab-btn ${activeTab === 'orders' ? 'active' : ''}`}
              >
                <ShoppingCart size={16} />
                <span>Orders ({orders.length})</span>
                {pendingOrdersCount > 0 && (
                  <span className="admin-tab-pill">{pendingOrdersCount} new</span>
                )}
              </button>

              <button
                onClick={() => { setActiveTab('hero'); setEditingProduct(null); }}
                className={`admin-tab-btn ${activeTab === 'hero' ? 'active' : ''}`}
              >
                <Film size={16} />
                <span>Hero Media</span>
              </button>

              <button
                onClick={() => { setActiveTab('sections'); setEditingProduct(null); }}
                className={`admin-tab-btn ${activeTab === 'sections' ? 'active' : ''}`}
              >
                <Layers size={16} />
                <span>Copy</span>
              </button>

              <button
                onClick={() => { setActiveTab('pricing'); setEditingProduct(null); }}
                className={`admin-tab-btn ${activeTab === 'pricing' ? 'active' : ''}`}
              >
                <Settings size={16} />
                <span>Pricing &amp; Contact</span>
              </button>

              <button
                onClick={() => { setActiveTab('cloud'); setEditingProduct(null); runDiagnostics(); }}
                className={`admin-tab-btn ${activeTab === 'cloud' ? 'active' : ''}`}
              >
                <CloudLightning size={16} />
                <span>DB &amp; R2</span>
              </button>
            </div>

            {/* Tab Body */}
            <div className="admin-content-scroll">
              {/* ============================================================== */}
              {/* TAB 1: STICKER PRODUCTS CATALOG                                */}
              {/* ============================================================== */}
              {activeTab === 'products' && (
                <>
                  {editingProduct === null ? (
                    <div className="admin-products-view">
                      <div className="admin-toolbar">
                        <div className="admin-search-wrap">
                          <Search size={16} className="admin-search-icon" />
                          <input
                            type="text"
                            placeholder="Search stickers by name, badge, or keyword..."
                            value={searchTerm}
                            onChange={(e) => setSearchTerm(e.target.value)}
                            className="admin-search-input"
                          />
                          {searchTerm && (
                            <button onClick={() => setSearchTerm('')} className="admin-search-clear">
                              <X size={14} />
                            </button>
                          )}
                        </div>

                        <div className="admin-toolbar-actions">
                          <button onClick={handleAddClick} className="admin-btn-primary">
                            <Plus size={16} /> Add New Sticker
                          </button>
                        </div>
                      </div>

                      <div className="admin-filters-bar">
                        <div className="admin-category-pills">
                          {[
                            { id: 'all', label: 'All Categories' },
                            { id: 'tech', label: 'Tech & Dev' },
                            { id: 'anime', label: 'Anime & Waifu' },
                            { id: 'meme', label: 'Pop Memes' },
                            { id: 'skins', label: 'Laptop Skins' },
                            { id: 'bumper', label: 'Reflective' }
                          ].map(c => (
                            <button
                              key={c.id}
                              onClick={() => setSelectedCategory(c.id)}
                              className={`admin-filter-pill ${selectedCategory === c.id ? 'active' : ''}`}
                            >
                              {c.label}
                            </button>
                          ))}
                        </div>

                        <div className="admin-flag-pills">
                          <button
                            onClick={() => setStatusFilter('all')}
                            className={`admin-status-pill ${statusFilter === 'all' ? 'active' : ''}`}
                          >
                            All ({localProducts.length})
                          </button>
                          <button
                            onClick={() => setStatusFilter('bestseller')}
                            className={`admin-status-pill ${statusFilter === 'bestseller' ? 'active' : ''}`}
                          >
                            Bestsellers ({bestSellerCount})
                          </button>
                          <button
                            onClick={() => setStatusFilter('hot')}
                            className={`admin-status-pill ${statusFilter === 'hot' ? 'active' : ''}`}
                          >
                            Hot Drops ({hotItemsCount})
                          </button>
                        </div>
                      </div>

                      {filteredProducts.length === 0 ? (
                        <div className="admin-empty-state">
                          <Package size={40} />
                          <h4>No stickers found</h4>
                          <p>Try resetting filters or search query.</p>
                          <button onClick={() => { setSearchTerm(''); setSelectedCategory('all'); setStatusFilter('all'); }} className="admin-btn-secondary">
                            Reset Filters
                          </button>
                        </div>
                      ) : (
                        <div className="admin-products-table">
                          <div className="admin-table-head">
                            <span style={{ width: '60px' }}>Image</span>
                            <span style={{ flex: 2 }}>Sticker Details</span>
                            <span style={{ width: '100px' }}>Price</span>
                            <span style={{ width: '130px' }}>Showcase Flags</span>
                            <span style={{ width: '120px', textAlign: 'right' }}>Actions</span>
                          </div>

                          {filteredProducts.map(p => {
                            const isHot = ['HOT ITEM', 'TRENDING', 'NEW DROP', 'HOLOGRAPHIC', 'LIMITED'].includes(p.badge);
                            return (
                              <div key={p.id} className="admin-table-row">
                                <div className="admin-row-img-wrap">
                                  <img src={p.image} alt="" className="admin-row-thumb" loading="lazy" />
                                </div>

                                <div className="admin-row-details">
                                  <div className="admin-row-title-wrap">
                                    <h4 className="admin-row-name">{p.name}</h4>
                                    {p.badge && (
                                      <span className={`admin-badge-tag ${p.badgeColor || 'yellow'}`}>
                                        {p.badge}
                                      </span>
                                    )}
                                  </div>
                                  <div className="admin-row-meta">
                                    <span className="admin-category-badge">{p.category.toUpperCase()}</span>
                                    <span>★ {p.rating || 4.9} ({p.reviewCount || 10} reviews)</span>
                                  </div>
                                </div>

                                <div className="admin-row-price">
                                  <span className="admin-price-current">₹{p.price}</span>
                                  {p.compareAtPrice && p.compareAtPrice > p.price && (
                                    <span className="admin-price-original">₹{p.compareAtPrice}</span>
                                  )}
                                </div>

                                <div className="admin-row-flags">
                                  <button
                                    onClick={() => handleQuickToggleBestseller(p.id, p.isBestSeller)}
                                    className={`admin-toggle-btn ${p.isBestSeller ? 'active-gold' : ''}`}
                                    title={p.isBestSeller ? 'Remove from Hall of Fame' : 'Feature in Hall of Fame'}
                                  >
                                    <Crown size={13} /> {p.isBestSeller ? 'Bestseller' : '+ Bestseller'}
                                  </button>

                                  <button
                                    onClick={() => handleQuickToggleHot(p.id, p.badge)}
                                    className={`admin-toggle-btn ${isHot ? 'active-flame' : ''}`}
                                    title={isHot ? 'Remove from Hot Drops' : 'Feature in Hot Drops'}
                                  >
                                    <Flame size={13} /> {isHot ? 'Hot Item' : '+ Hot Item'}
                                  </button>
                                </div>

                                <div className="admin-row-actions">
                                  <button
                                    onClick={() => handleEditClick(p)}
                                    className="admin-action-btn edit"
                                    title="Edit Sticker"
                                  >
                                    <Edit2 size={15} />
                                  </button>
                                  <button
                                    onClick={() => handleDuplicateProduct(p)}
                                    className="admin-action-btn copy"
                                    title="Duplicate Sticker"
                                  >
                                    <Copy size={15} />
                                  </button>
                                  <button
                                    onClick={() => handleDeleteProduct(p.id, p.name)}
                                    className="admin-action-btn delete"
                                    title="Delete Sticker"
                                  >
                                    <Trash2 size={15} />
                                  </button>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  ) : (
                    /* Add / Edit Form */
                    <div className="admin-form-container">
                      <div className="admin-form-header">
                        <h3>{productForm.id ? 'Edit Sticker Details' : 'Add New Sticker Drop'}</h3>
                        <button onClick={() => setEditingProduct(null)} className="admin-btn-ghost">
                          <X size={16} /> Back to Catalog
                        </button>
                      </div>

                      <div className="admin-form-split">
                        <form onSubmit={handleSaveProduct} className="admin-form-fields">
                          <div className="admin-field-group">
                            <label className="admin-label">Sticker Name *</label>
                            <input
                              type="text"
                              required
                              placeholder="e.g. Cyber Shogun Warrior Decal"
                              value={productForm.name}
                              onChange={(e) => setProductForm(prev => ({ ...prev, name: e.target.value }))}
                              className="admin-text-input"
                            />
                          </div>

                          <div className="admin-form-row two-col">
                            <div className="admin-field-group">
                              <label className="admin-label">Category *</label>
                              <select
                                value={productForm.category}
                                onChange={(e) => setProductForm(prev => ({ ...prev, category: e.target.value }))}
                                className="admin-select-input"
                              >
                                <option value="tech">Tech &amp; Dev</option>
                                <option value="anime">Anime &amp; Waifu</option>
                                <option value="meme">Pop Memes</option>
                                <option value="skins">Laptop Skins</option>
                                <option value="bumper">Reflective Bumper</option>
                              </select>
                            </div>

                            <div className="admin-field-group">
                              <label className="admin-label">Badge Label (Optional)</label>
                              <input
                                type="text"
                                placeholder="e.g. HOT ITEM, NEW, HOLOGRAPHIC"
                                value={productForm.badge}
                                onChange={(e) => setProductForm(prev => ({ ...prev, badge: e.target.value }))}
                                className="admin-text-input"
                              />
                            </div>
                          </div>

                          <div className="admin-form-row two-col">
                            <div className="admin-field-group">
                              <label className="admin-label">Selling Price (₹) *</label>
                              <input
                                type="number"
                                required
                                min="1"
                                value={productForm.price}
                                onChange={(e) => setProductForm(prev => ({ ...prev, price: e.target.value }))}
                                className="admin-text-input"
                              />
                            </div>

                            <div className="admin-field-group">
                              <label className="admin-label">Original Price (₹)</label>
                              <input
                                type="number"
                                min="1"
                                placeholder="e.g. 79"
                                value={productForm.compareAtPrice}
                                onChange={(e) => setProductForm(prev => ({ ...prev, compareAtPrice: e.target.value }))}
                                className="admin-text-input"
                              />
                            </div>
                          </div>

                          {/* Image Selector & R2 Uploader */}
                          <div className="admin-field-group admin-upload-box">
                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px' }}>
                              <label className="admin-label" style={{ margin: 0 }}>Sticker Artwork</label>
                              <span style={{ fontSize: '0.68rem', color: 'var(--text-secondary)' }}>
                                {r2Status.configured ? 'Uploads straight to Cloudflare R2' : 'Fallback image compression active'}
                              </span>
                            </div>

                            <div style={{ display: 'flex', gap: '8px', marginBottom: '10px', flexWrap: 'wrap' }}>
                              <select
                                value={productForm.image.startsWith('/stickers/') ? productForm.image.replace('/stickers/', '') : ''}
                                onChange={(e) => {
                                  if (e.target.value) {
                                    setProductForm(prev => ({ ...prev, image: `/stickers/${e.target.value}` }));
                                  }
                                }}
                                className="admin-select-input"
                                style={{ flex: 1, minWidth: '180px' }}
                              >
                                <option value="">-- Pick from Stock Sticker Assets --</option>
                                {stickerImages.map(img => (
                                  <option key={img} value={img}>{img}</option>
                                ))}
                              </select>

                              <button
                                type="button"
                                onClick={() => fileInputRef.current?.click()}
                                className="admin-btn-secondary"
                                disabled={uploading}
                              >
                                <Upload size={14} /> {uploading ? 'Uploading...' : r2Status.configured ? 'Upload to R2' : 'Upload Image'}
                              </button>
                              <input
                                type="file"
                                ref={fileInputRef}
                                onChange={(e) => handleImageFile(e.target.files[0])}
                                accept="image/*"
                                style={{ display: 'none' }}
                              />
                            </div>

                            <input
                              type="text"
                              placeholder="Or paste Cloudflare R2 / external image URL..."
                              value={productForm.image}
                              onChange={(e) => setProductForm(prev => ({ ...prev, image: e.target.value }))}
                              className="admin-text-input"
                            />

                            {uploading && (
                              <div className="admin-progress-bar">
                                <div className="admin-progress-fill" style={{ width: `${uploadProgress}%` }}></div>
                              </div>
                            )}
                          </div>

                          {/* Merchandising Toggles */}
                          <div className="admin-form-row two-col" style={{ background: 'rgba(255,255,255,0.02)', padding: '12px', borderRadius: '8px', border: '1px solid var(--border-color)' }}>
                            <label className="admin-checkbox-label">
                              <input
                                type="checkbox"
                                checked={productForm.isBestSeller}
                                onChange={(e) => setProductForm(prev => ({ ...prev, isBestSeller: e.target.checked }))}
                              />
                              <span>Feature in <strong>Hall of Fame (Bestsellers)</strong></span>
                            </label>

                            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                              <label className="admin-label" style={{ margin: 0 }}>Badge Style:</label>
                              <select
                                value={productForm.badgeColor}
                                onChange={(e) => setProductForm(prev => ({ ...prev, badgeColor: e.target.value }))}
                                className="admin-select-input"
                                style={{ width: '130px', padding: '6px' }}
                              >
                                <option value="yellow">Light Pill</option>
                                <option value="purple">Solid Black</option>
                                <option value="cyan">Subtle Zinc</option>
                              </select>
                            </div>
                          </div>

                          <div className="admin-field-group">
                            <label className="admin-label">Product Description</label>
                            <textarea
                              rows={2}
                              value={productForm.description}
                              onChange={(e) => setProductForm(prev => ({ ...prev, description: e.target.value }))}
                              className="admin-text-input"
                              placeholder="Describe material, vibe, and application..."
                            />
                          </div>

                          <div className="admin-field-group">
                            <label className="admin-label">Bullet Features / Specs (1 per line)</label>
                            <textarea
                              rows={3}
                              value={productForm.featuresText}
                              onChange={(e) => setProductForm(prev => ({ ...prev, featuresText: e.target.value }))}
                              className="admin-text-input"
                            />
                          </div>

                          <div className="admin-form-actions">
                            <button type="submit" className="admin-btn-primary">
                              <Save size={16} /> Save Sticker to Database
                            </button>
                            <button type="button" onClick={() => setEditingProduct(null)} className="admin-btn-secondary">
                              Cancel
                            </button>
                          </div>
                        </form>

                        {/* Right: Live Preview Box */}
                        <div className="admin-preview-col">
                          <span className="admin-preview-label">Live Storefront Card Preview</span>
                          <div className="admin-mock-card">
                            <div className="admin-mock-img-box">
                              {productForm.image ? (
                                <img src={productForm.image} alt={productForm.name} className="admin-mock-sticker" />
                              ) : (
                                <div className="admin-mock-placeholder">No Image Selected</div>
                              )}
                              {productForm.badge && (
                                <span className={`badge badge-${productForm.badgeColor || 'yellow'}`} style={{ position: 'absolute', top: '10px', left: '10px' }}>
                                  {productForm.badge}
                                </span>
                              )}
                            </div>

                            <div className="admin-mock-body">
                              <span className="admin-category-badge">{productForm.category.toUpperCase()}</span>
                              <h4 style={{ margin: '6px 0 4px 0', fontSize: '1rem', color: '#fff' }}>
                                {productForm.name || 'Untitled Sticker'}
                              </h4>

                              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', margin: '4px 0 10px 0' }}>
                                <span style={{ fontSize: '1.1rem', fontWeight: '900', color: 'var(--neon-yellow)' }}>₹{productForm.price}</span>
                                {productForm.compareAtPrice && Number(productForm.compareAtPrice) > Number(productForm.price) && (
                                  <span style={{ textDecoration: 'line-through', color: 'var(--text-muted)', fontSize: '0.8rem' }}>
                                    ₹{productForm.compareAtPrice}
                                  </span>
                                )}
                              </div>

                              <p style={{ fontSize: '0.75rem', color: 'var(--text-secondary)', lineHeight: '1.4' }}>
                                {productForm.description || 'Sticker description will appear here on your customer store.'}
                              </p>
                            </div>
                          </div>
                        </div>
                      </div>
                    </div>
                  )}
                </>
              )}

              {/* ============================================================== */}
              {/* TAB 2: INCOMING ORDERS (REAL-TIME SYNC + SEARCH)               */}
              {/* ============================================================== */}
              {activeTab === 'orders' && (
                <div className="admin-orders-view">
                  <div className="admin-toolbar" style={{ flexWrap: 'wrap', gap: '12px' }}>
                    <div className="admin-search-wrap" style={{ minWidth: '220px' }}>
                      <Search size={16} className="admin-search-icon" />
                      <input
                        type="text"
                        placeholder="Search Order ID, customer name, or phone..."
                        value={orderSearch}
                        onChange={(e) => setOrderSearch(e.target.value)}
                        className="admin-search-input"
                      />
                      {orderSearch && (
                        <button onClick={() => setOrderSearch('')} className="admin-search-clear">
                          <X size={14} />
                        </button>
                      )}
                    </div>

                    <button onClick={handleCreateDemoOrder} className="admin-btn-secondary" style={{ fontSize: '0.75rem' }}>
                      <Plus size={14} /> Generate Test Order
                    </button>
                  </div>

                  <div className="admin-status-filters" style={{ marginBottom: '16px' }}>
                    {['all', 'Pending', 'Shipped', 'Delivered', 'Cancelled'].map(s => (
                      <button
                        key={s}
                        onClick={() => setOrderStatusFilter(s)}
                        className={`admin-filter-pill ${orderStatusFilter === s ? 'active' : ''}`}
                      >
                        {s === 'all' ? `All Orders (${orders.length})` : `${s} (${orders.filter(o => o.status === s).length})`}
                      </button>
                    ))}
                  </div>

                  {filteredOrders.length === 0 ? (
                    <div className="admin-empty-state">
                      <ShoppingCart size={40} />
                      <h4>{orders.length === 0 ? 'No orders placed yet' : 'No matching orders found'}</h4>
                      <p>
                        {orders.length === 0
                          ? 'When customers complete Express WhatsApp Checkout, orders save here automatically in real time.'
                          : 'Try clearing the order search or status filter.'}
                      </p>
                      {orders.length === 0 ? (
                        <button onClick={handleCreateDemoOrder} className="admin-btn-primary" style={{ marginTop: '12px' }}>
                          Generate Sample Customer Order
                        </button>
                      ) : (
                        <button onClick={() => { setOrderSearch(''); setOrderStatusFilter('all'); }} className="admin-btn-secondary" style={{ marginTop: '12px' }}>
                          Reset Order Filters
                        </button>
                      )}
                    </div>
                  ) : (
                    <div className="admin-orders-list">
                      {filteredOrders.map(order => (
                        <div key={order.id} className="admin-order-card">
                          <div className="admin-order-header">
                            <div>
                              <span className="admin-order-id">#{order.id}</span>
                              <span className="admin-order-date">
                                {order.createdAt ? new Date(order.createdAt).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' }) : 'Recent'}
                              </span>
                            </div>

                            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                              <select
                                value={order.status || 'Pending'}
                                onChange={(e) => handleUpdateOrderStatus(order.id, e.target.value)}
                                className={`admin-status-dropdown ${order.status?.toLowerCase() || 'pending'}`}
                              >
                                <option value="Pending">Pending (Processing)</option>
                                <option value="Shipped">Shipped (In Transit)</option>
                                <option value="Delivered">Delivered</option>
                                <option value="Cancelled">Cancelled</option>
                              </select>
                              <button onClick={() => handleDeleteOrder(order.id)} className="admin-action-btn delete" title="Delete Order">
                                <Trash2 size={14} />
                              </button>
                            </div>
                          </div>

                          <div className="admin-order-grid">
                            <div className="admin-order-col">
                              <span className="admin-order-col-title">Customer &amp; Delivery Details</span>
                              <div className="admin-order-info-line">
                                <strong>{order.shipping?.name || 'Customer'}</strong>
                              </div>
                              <div className="admin-order-info-line">
                                <Phone size={13} style={{ color: 'var(--neon-cyan)' }} />
                                <a href={`tel:${order.shipping?.phone}`} style={{ color: '#fff', textDecoration: 'none' }}>
                                  {order.shipping?.phone}
                                </a>
                                {order.shipping?.phone && (
                                  <a
                                    href={`https://wa.me/91${order.shipping.phone.replace(/\D/g, '')}?text=Hi%20${encodeURIComponent(order.shipping.name || '')},%20regarding%20your%20Kenyak%20Stickers%20Order%20%23${order.id}`}
                                    target="_blank"
                                    rel="noreferrer"
                                    className="admin-whatsapp-btn"
                                    title="Open WhatsApp Chat"
                                  >
                                    Chat on WhatsApp
                                  </a>
                                )}
                              </div>
                              <div className="admin-order-info-line" style={{ alignItems: 'flex-start' }}>
                                <MapPin size={13} style={{ color: 'var(--neon-purple)', flexShrink: 0, marginTop: '3px' }} />
                                <span>
                                  {order.shipping?.address}, {order.shipping?.city} - {order.shipping?.pincode}{order.shipping?.state ? ` (${order.shipping.state})` : ''}
                                </span>
                              </div>
                              <div className="admin-order-info-line" style={{ marginTop: '6px', justifyContent: 'space-between' }}>
                                <span style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                                  <Truck size={13} style={{ color: 'var(--neon-yellow)' }} />
                                  Channel: <strong>{order.paymentMethod || 'WhatsApp'}</strong>
                                </span>
                                <button
                                  type="button"
                                  onClick={() => handleCopyAddress(order)}
                                  className="admin-mini-copy-btn"
                                >
                                  <Copy size={12} /> Copy Address
                                </button>
                              </div>
                            </div>

                            <div className="admin-order-col">
                              <span className="admin-order-col-title">Ordered Stickers ({(order.items || []).length})</span>
                              <div className="admin-order-items-list">
                                {(order.items || []).map((item, idx) => (
                                  <div key={idx} className="admin-order-item-row">
                                    <img src={item.image} alt="" className="admin-order-item-thumb" />
                                    <div style={{ flex: 1 }}>
                                      <div style={{ fontSize: '0.8rem', fontWeight: 'bold', color: '#fff' }}>{item.name}</div>
                                      <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>Qty: {item.quantity} × ₹{item.price}</div>
                                    </div>
                                    <div style={{ fontWeight: '800', color: 'var(--neon-yellow)' }}>
                                      ₹{(item.price || 0) * (item.quantity || 1)}
                                    </div>
                                  </div>
                                ))}
                              </div>

                              <div className="admin-order-total-bar">
                                <span>Grand Total:</span>
                                <span style={{ fontSize: '1.1rem', fontWeight: '900', color: 'var(--neon-yellow)' }}>
                                  ₹{order.total}
                                </span>
                              </div>
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* ============================================================== */}
              {/* TAB 3: HERO VIDEOS & IMAGES MANAGER                            */}
              {/* ============================================================== */}
              {activeTab === 'hero' && (
                <form onSubmit={handleSaveHeroMedia} className="admin-settings-form">
                  <div className="admin-section-block">
                    <h4>Hero Background Mode</h4>
                    <p>Switch seamlessly between a looping background video or a high-contrast static banner image.</p>

                    <div className="admin-hero-mode-switch">
                      <button
                        type="button"
                        onClick={() => setHeroForm(prev => ({ ...prev, heroMediaType: 'video' }))}
                        className={`admin-hero-mode-btn ${heroForm.heroMediaType === 'video' ? 'active' : ''}`}
                      >
                        <Film size={16} /> Looping Hero Video
                      </button>
                      <button
                        type="button"
                        onClick={() => setHeroForm(prev => ({ ...prev, heroMediaType: 'image' }))}
                        className={`admin-hero-mode-btn ${heroForm.heroMediaType === 'image' ? 'active' : ''}`}
                      >
                        <ImageIcon size={16} /> Hero Banner Image
                      </button>
                    </div>

                    {/* Live Hero Preview Box */}
                    <div className="admin-hero-preview-box">
                      {heroForm.heroMediaType === 'image' && heroForm.heroImageUrl ? (
                        <img
                          src={heroForm.heroImageUrl}
                          alt="Hero Preview"
                          className="admin-hero-preview-media"
                        />
                      ) : heroForm.heroMediaType === 'image' ? (
                        <div className="admin-hero-preview-empty">
                          Upload an image or paste an image URL below to preview your Hero Banner
                        </div>
                      ) : (
                        <video
                          key={heroForm.heroVideoUrl}
                          src={heroForm.heroVideoUrl}
                          autoPlay
                          loop
                          muted
                          playsInline
                          className="admin-hero-preview-media"
                        />
                      )}

                      <div
                        className="admin-hero-preview-overlay"
                        style={{ backgroundColor: `rgba(0, 0, 0, ${heroForm.heroOverlayOpacity})` }}
                      />

                      <div className="admin-hero-preview-ui">
                        <span className="admin-hero-preview-badge">LIVE HERO PREVIEW</span>
                        <div className="admin-hero-preview-cta-pill">Shop Stickers →</div>
                      </div>
                    </div>

                    {/* Overlay Opacity Slider */}
                    <div className="admin-field-group" style={{ marginTop: '16px' }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px' }}>
                        <label className="admin-label" style={{ margin: 0, display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                          <Sliders size={13} /> Contrast Overlay Darkness
                        </label>
                        <strong style={{ fontSize: '0.8rem', color: '#fff' }}>
                          {Math.round(Number(heroForm.heroOverlayOpacity || 0) * 100)}%
                        </strong>
                      </div>
                      <input
                        type="range"
                        min="0"
                        max="0.75"
                        step="0.05"
                        value={heroForm.heroOverlayOpacity}
                        onChange={(e) => setHeroForm(prev => ({ ...prev, heroOverlayOpacity: Number(e.target.value) }))}
                        style={{ width: '100%', accentColor: '#ffffff', cursor: 'pointer' }}
                      />
                    </div>
                  </div>

                  {/* Media Upload & Picker */}
                  <div className="admin-section-block">
                    <h4>
                      {heroForm.heroMediaType === 'video' ? 'Hero Video Source (MP4 / WebM)' : 'Hero Image Source (JPG / PNG / WebP)'}
                    </h4>
                    <p>
                      {heroForm.heroMediaType === 'video'
                        ? 'Upload a new video to Cloudflare R2, pick one of your existing studio clips, or paste any direct MP4 URL.'
                        : 'Upload a crisp banner image to Cloudflare R2 (or fallback compressed storage) or paste a direct image URL.'}
                    </p>

                    {heroForm.heroMediaType === 'video' && (
                      <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', marginBottom: '14px' }}>
                        {STOCK_HERO_VIDEOS.map((clip) => (
                          <button
                            key={clip.url}
                            type="button"
                            onClick={() => setHeroForm(prev => ({ ...prev, heroVideoUrl: clip.url }))}
                            className={`admin-filter-pill ${heroForm.heroVideoUrl === clip.url ? 'active' : ''}`}
                          >
                            <Film size={12} style={{ marginRight: '5px', verticalAlign: '-1px' }} />
                            {clip.label}
                          </button>
                        ))}
                      </div>
                    )}

                    <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap', marginBottom: '12px' }}>
                      <button
                        type="button"
                        onClick={() => heroFileInputRef.current?.click()}
                        disabled={heroUploading}
                        className="admin-btn-secondary"
                      >
                        <Upload size={15} />
                        {heroUploading
                          ? 'Uploading...'
                          : heroForm.heroMediaType === 'video'
                            ? 'Upload Video to R2 (.mp4 / .webm)'
                            : 'Upload Banner Image'}
                      </button>
                      <input
                        type="file"
                        ref={heroFileInputRef}
                        accept={heroForm.heroMediaType === 'video' ? 'video/mp4,video/webm,video/quicktime' : 'image/*'}
                        onChange={(e) => handleHeroFileUpload(e.target.files[0])}
                        style={{ display: 'none' }}
                      />

                      <span style={{ fontSize: '0.72rem', color: 'var(--text-secondary)', alignSelf: 'center' }}>
                        {r2Status.configured
                          ? 'Cloudflare R2 active — supports full HD videos & images.'
                          : 'R2 keys not wired in Vercel yet (images fall back cleanly; videos need R2 or an MP4 link).'}
                      </span>
                    </div>

                    {heroUploading && (
                      <div className="admin-progress-bar" style={{ marginBottom: '12px' }}>
                        <div className="admin-progress-fill" style={{ width: `${heroUploadProgress}%` }}></div>
                      </div>
                    )}

                    <div className="admin-field-group">
                      <label className="admin-label">
                        {heroForm.heroMediaType === 'video' ? 'Active Video URL' : 'Active Banner Image URL'}
                      </label>
                      <input
                        type="text"
                        placeholder={heroForm.heroMediaType === 'video' ? 'https://... or /vedios/...' : 'https://... image URL'}
                        value={heroForm.heroMediaType === 'video' ? heroForm.heroVideoUrl : heroForm.heroImageUrl}
                        onChange={(e) => {
                          const val = e.target.value;
                          setHeroForm(prev =>
                            prev.heroMediaType === 'video'
                              ? { ...prev, heroVideoUrl: val }
                              : { ...prev, heroImageUrl: val }
                          );
                        }}
                        className="admin-text-input"
                      />
                    </div>
                  </div>

                  <button type="submit" className="admin-btn-primary" style={{ padding: '12px 24px' }}>
                    <Save size={16} /> Save &amp; Publish Hero Media to Database
                  </button>
                </form>
              )}

              {/* ============================================================== */}
              {/* TAB 4: STOREFRONT SECTIONS & COPY                              */}
              {/* ============================================================== */}
              {activeTab === 'sections' && (
                <form onSubmit={handleSaveSettings} className="admin-settings-form">
                  <div className="admin-section-block">
                    <h4>"Hot Items" Section Controls</h4>
                    <p>Customize the headline and description above your Hot Drops grid.</p>

                    <div className="admin-field-group">
                      <label className="admin-label">Section Title</label>
                      <input
                        type="text"
                        value={settingsForm.hotSectionTitle}
                        onChange={(e) => setSettingsForm(prev => ({ ...prev, hotSectionTitle: e.target.value }))}
                        className="admin-text-input"
                      />
                    </div>
                    <div className="admin-field-group">
                      <label className="admin-label">Section Subtitle</label>
                      <textarea
                        rows={2}
                        value={settingsForm.hotSectionSubtitle}
                        onChange={(e) => setSettingsForm(prev => ({ ...prev, hotSectionSubtitle: e.target.value }))}
                        className="admin-text-input"
                      />
                    </div>
                  </div>

                  <div className="admin-section-block">
                    <h4>"Best Sellers / Hall of Fame" Section Controls</h4>
                    <p>Customize the headline above your all-time customer favorites.</p>

                    <div className="admin-field-group">
                      <label className="admin-label">Section Title</label>
                      <input
                        type="text"
                        value={settingsForm.bestsellerSectionTitle}
                        onChange={(e) => setSettingsForm(prev => ({ ...prev, bestsellerSectionTitle: e.target.value }))}
                        className="admin-text-input"
                      />
                    </div>
                  </div>

                  <div className="admin-section-block">
                    <h4>"Category Story Orbs" Section Controls</h4>
                    <p>Customize the headline and description above the auto-scrolling category bubbles.</p>

                    <div className="admin-field-group">
                      <label className="admin-label">Section Title</label>
                      <input
                        type="text"
                        value={settingsForm.categoriesSectionTitle}
                        onChange={(e) => setSettingsForm(prev => ({ ...prev, categoriesSectionTitle: e.target.value }))}
                        className="admin-text-input"
                      />
                    </div>
                    <div className="admin-field-group">
                      <label className="admin-label">Section Subtitle</label>
                      <textarea
                        rows={2}
                        value={settingsForm.categoriesSectionSubtitle}
                        onChange={(e) => setSettingsForm(prev => ({ ...prev, categoriesSectionSubtitle: e.target.value }))}
                        className="admin-text-input"
                      />
                    </div>
                  </div>

                  <div className="admin-section-block">
                    <h4>Sliding Marquee Promo Ticker</h4>

                    <div className="admin-field-group">
                      <label className="admin-label">Sliding Marquee Promo Items (Separated by comma)</label>
                      <input
                        type="text"
                        value={settingsForm.marqueeTextCsv}
                        onChange={(e) => setSettingsForm(prev => ({ ...prev, marqueeTextCsv: e.target.value }))}
                        className="admin-text-input"
                      />
                    </div>
                  </div>

                  <button type="submit" className="admin-btn-primary" style={{ padding: '12px 24px' }}>
                    <Save size={16} /> Save All Storefront Copy
                  </button>
                </form>
              )}

              {/* ============================================================== */}
              {/* TAB 5: PRICING, SHIPPING & CONTACT                             */}
              {/* ============================================================== */}
              {activeTab === 'pricing' && (
                <form onSubmit={handleSaveSettings} className="admin-settings-form">
                  <div className="admin-section-block">
                    <h4>Pricing Thresholds &amp; Mystery Upgrades</h4>
                    <p>Adjust the free shipping threshold and the cart drawer mystery upsell prices.</p>

                    <div className="admin-form-row three-col">
                      <div className="admin-field-group">
                        <label className="admin-label">Free Shipping Minimum (₹)</label>
                        <input
                          type="number"
                          value={settingsForm.freeShippingThreshold}
                          onChange={(e) => setSettingsForm(prev => ({ ...prev, freeShippingThreshold: e.target.value }))}
                          className="admin-text-input"
                        />
                      </div>
                      <div className="admin-field-group">
                        <label className="admin-label">Mystery Sticker Price (₹)</label>
                        <input
                          type="number"
                          value={settingsForm.mysteryStickerPrice}
                          onChange={(e) => setSettingsForm(prev => ({ ...prev, mysteryStickerPrice: e.target.value }))}
                          className="admin-text-input"
                        />
                      </div>
                      <div className="admin-field-group">
                        <label className="admin-label">Mystery Decal Price (₹)</label>
                        <input
                          type="number"
                          value={settingsForm.mysteryDecalPrice}
                          onChange={(e) => setSettingsForm(prev => ({ ...prev, mysteryDecalPrice: e.target.value }))}
                          className="admin-text-input"
                        />
                      </div>
                    </div>
                  </div>

                  <div className="admin-section-block">
                    <h4>Brand Contact &amp; Footer Info</h4>
                    <p>Customer support contact details shown in the footer.</p>

                    <div className="admin-form-row two-col">
                      <div className="admin-field-group">
                        <label className="admin-label">Support Email</label>
                        <input
                          type="email"
                          value={settingsForm.contactEmail}
                          onChange={(e) => setSettingsForm(prev => ({ ...prev, contactEmail: e.target.value }))}
                          className="admin-text-input"
                        />
                      </div>
                      <div className="admin-field-group">
                        <label className="admin-label">Support Phone / WhatsApp</label>
                        <input
                          type="text"
                          value={settingsForm.contactPhone}
                          onChange={(e) => setSettingsForm(prev => ({ ...prev, contactPhone: e.target.value }))}
                          className="admin-text-input"
                        />
                      </div>
                    </div>

                    <div className="admin-field-group">
                      <label className="admin-label">Physical Office / Dispatch Address</label>
                      <input
                        type="text"
                        value={settingsForm.contactAddress}
                        onChange={(e) => setSettingsForm(prev => ({ ...prev, contactAddress: e.target.value }))}
                        className="admin-text-input"
                      />
                    </div>
                  </div>

                  <button type="submit" className="admin-btn-primary" style={{ padding: '12px 24px' }}>
                    <Save size={16} /> Save Pricing &amp; Contact Settings
                  </button>
                </form>
              )}

              {/* ============================================================== */}
              {/* TAB 6: DB & CLOUDFLARE R2 DIAGNOSTICS                          */}
              {/* ============================================================== */}
              {activeTab === 'cloud' && (
                <div className="admin-settings-form">
                  {/* Firestore Database Status */}
                  <div className="admin-section-block">
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px' }}>
                      <div>
                        <h4>1. Firebase Firestore Database</h4>
                        <p style={{ margin: 0 }}>Stores products, storefront settings, hero config, and live WhatsApp orders.</p>
                      </div>
                      <button type="button" onClick={runDiagnostics} className="admin-btn-ghost">
                        <RefreshCw size={14} /> Re-check
                      </button>
                    </div>

                    {isFirebaseConfigured && firestoreCheck.ok ? (
                      <div className="admin-alert-box success">
                        <Check size={18} />
                        <div>
                          <strong>Firebase Cloud Firestore is Active ({firestoreCheck.message})</strong>
                          <p style={{ margin: '2px 0 0 0', fontSize: '0.75rem' }}>
                            Every product, hero media update, setting, and checkout order writes live to Firestore.
                          </p>
                        </div>
                      </div>
                    ) : (
                      <div className="admin-alert-box warning">
                        <AlertCircle size={18} />
                        <div>
                          <strong>Firestore Warning / Local Storage Fallback</strong>
                          <p style={{ margin: '2px 0 0 0', fontSize: '0.75rem' }}>
                            {firestoreCheck.message}. Changes are saved locally in browser storage until Firestore rules/connection allow writes.
                          </p>
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Cloudflare R2 Status */}
                  <div className="admin-section-block">
                    <h4>2. Cloudflare R2 Object Storage (Media CDN)</h4>
                    <p>Stores uploaded sticker artwork and full-HD Hero `.mp4` videos cleanly outside Firestore’s 1 MB document limit.</p>

                    {r2Status.configured ? (
                      <div className="admin-alert-box success">
                        <Check size={18} />
                        <div>
                          <strong>Cloudflare R2 Connected! (Bucket: {r2Status.bucket})</strong>
                          <p style={{ margin: '2px 0 0 0', fontSize: '0.75rem' }}>
                            Public CDN URL: <code>{r2Status.publicUrl}</code>
                          </p>
                        </div>
                      </div>
                    ) : (
                      <div className="admin-alert-box warning" style={{ flexDirection: 'column', alignItems: 'stretch' }}>
                        <div style={{ display: 'flex', gap: '10px', alignItems: 'flex-start' }}>
                          <AlertCircle size={18} style={{ flexShrink: 0, marginTop: '2px' }} />
                          <div>
                            <strong>R2 Presign API Ready — Add Your 5 Environment Variables in Vercel</strong>
                            <p style={{ margin: '4px 0 0 0', fontSize: '0.75rem' }}>
                              {r2Status.missing && r2Status.missing.length > 0
                                ? `Missing in Vercel: ${r2Status.missing.join(', ')}`
                                : 'R2 keys are not configured yet (image uploads fall back to compressed Data URLs; videos need R2 keys or a hosted URL).'}
                            </p>
                          </div>
                        </div>

                        <div className="admin-r2-setup-box">
                          <div><strong>Step A — Add to Vercel Project Settings → Environment Variables:</strong></div>
                          <code>R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY, R2_BUCKET_NAME, R2_PUBLIC_URL</code>
                          <div style={{ marginTop: '8px' }}><strong>Step B — Add CORS Policy in Cloudflare R2 Bucket Settings:</strong></div>
                          <code>{`[{"AllowedOrigins":["https://kenyak.vercel.app","http://localhost:5173"],"AllowedMethods":["PUT","GET","HEAD"],"AllowedHeaders":["*"]}]`}</code>
                        </div>
                      </div>
                    )}
                  </div>

                  {/* 1-Click Backup & Restore */}
                  <div className="admin-section-block">
                    <h4>3. Full Catalog Backup &amp; Firestore Sync</h4>
                    <p>Export your full catalog + orders to JSON, restore a backup, or push local items straight to Firestore.</p>

                    <div style={{ display: 'flex', gap: '12px', flexWrap: 'wrap', marginTop: '12px' }}>
                      <button onClick={handleExportJSON} className="admin-btn-primary">
                        <Download size={16} /> Download Backup (.json)
                      </button>

                      <button onClick={() => jsonImportRef.current?.click()} className="admin-btn-secondary">
                        <Upload size={16} /> Restore Backup (.json)
                      </button>
                      <input
                        type="file"
                        ref={jsonImportRef}
                        onChange={handleImportJSON}
                        accept=".json,application/json"
                        style={{ display: 'none' }}
                      />

                      <button
                        onClick={handleBootstrapFirestore}
                        disabled={!isFirebaseConfigured}
                        className="admin-btn-secondary"
                        style={{ opacity: isFirebaseConfigured ? 1 : 0.5 }}
                      >
                        <CloudLightning size={16} /> Sync Catalog &amp; Settings to Firestore
                      </button>

                      <button onClick={handleResetToDefault} className="admin-btn-ghost" style={{ color: '#f87171' }}>
                        <RefreshCw size={14} /> Reset to Factory 54 Stickers
                      </button>
                    </div>

                    {syncLogs.length > 0 && (
                      <div className="admin-sync-console">
                        {syncLogs.map((log, idx) => (
                          <div key={idx}>{log}</div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
