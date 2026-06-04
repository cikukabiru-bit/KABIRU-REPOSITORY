/**
 * AgriRada - Progressive Web App Client Logic
 * Implements offline databases, bilingual toggling, returns calculators,
 * Price Radar & Buyer Match agents, human review safety flags, and offline syncing.
 */

// --- Default Mock Databases ---
const DEFAULT_PRICES = [
  { id: 1, market: 'Nairobi', county: 'Nyandarua', variety: 'Shangi', price: 48, prevPrice: 42, trend: 'Rising', lastUpdated: '2026-06-04T10:30:00Z' },
  { id: 2, market: 'Nakuru', county: 'Nakuru', variety: 'Shangi', price: 42, prevPrice: 41, trend: 'Stable', lastUpdated: '2026-06-04T09:15:00Z' },
  { id: 3, market: 'Mombasa', county: 'Meru', variety: 'Dutch Robyjn', price: 55, prevPrice: 62, trend: 'Falling', lastUpdated: '2026-06-04T08:00:00Z' },
  { id: 4, market: 'Eldoret', county: 'Elgeyo Marakwet', variety: 'Kerr\'s Pink', price: 38, prevPrice: 38, trend: 'Stable', lastUpdated: '2026-06-03T16:00:00Z' },
  { id: 5, market: 'Kisumu', county: 'Bomet', variety: 'Shangi', price: 46, prevPrice: 40, trend: 'Rising', lastUpdated: '2026-06-04T07:45:00Z' },
  { id: 6, market: 'Karatina/Nyeri', county: 'Nyandarua', variety: 'Shangi', price: 39, prevPrice: 39, trend: 'Stable', lastUpdated: '2026-06-04T11:00:00Z' },
  { id: 7, market: 'Nairobi', county: 'Narok', variety: 'Dutch Robyjn', price: 52, prevPrice: 50, trend: 'Rising', lastUpdated: '2026-06-04T10:30:00Z' },
  { id: 8, market: 'Mombasa', county: 'Bomet', variety: 'Shangi', price: 58, prevPrice: 45, trend: 'Rising', lastUpdated: '2026-06-04T11:30:00Z' } // Price rise > 20% for testing!
];

const DEFAULT_BUYERS = [
  { id: 1, name: 'Kapa Potato Processors Ltd', type: 'Chips Processor', location: 'Nairobi', qtyNeeded: 8000, minQty: 2000, deadlineDays: 3, quality: 'Grade A Shangi, Clean, Dry', verified: true },
  { id: 2, name: 'Mama MBoga Wholesalers', type: 'Wholesaler', location: 'Nakuru', qtyNeeded: 3000, minQty: 500, deadlineDays: 4, quality: 'Any Grade, Mix', verified: true },
  { id: 3, name: 'Safariland Hotels Supplier', type: 'Hotel Supplier', location: 'Mombasa', qtyNeeded: 4500, minQty: 1000, deadlineDays: 2, quality: 'Grade A Dutch Robyjn', verified: false },
  { id: 4, name: 'Alliance High School Canteen', type: 'School Supplier', location: 'Karatina/Nyeri', qtyNeeded: 2500, minQty: 2000, deadlineDays: 7, quality: 'Grade B Shangi', verified: false },
  { id: 5, name: 'QuickMart Supermarket', type: 'Supermarket Supplier', location: 'Eldoret', qtyNeeded: 1200, minQty: 200, deadlineDays: 5, quality: 'Grade A Cleaned, Packaged', verified: true },
  { id: 6, name: 'Naivasha Aggregation Union', type: 'Retail Trader', location: 'Nakuru', qtyNeeded: 12000, minQty: 5000, deadlineDays: 1, quality: 'Grade A, Shangi', verified: true }
];

// --- State Variables ---
let prices = [];
let buyers = [];
let inquiries = [];
let currentLanguage = 'EN'; // EN or SW
let currentUser = null;
let currentTab = 'landing';
let deferredPrompt = null;
let databaseSyncTime = new Date('2026-06-04T12:00:00Z').toISOString();

// --- Initialization ---
document.addEventListener('DOMContentLoaded', () => {
  initDatabase();
  initPWA();
  setupEventListeners();
  updateNetworkStatus();
  switchTab('landing');
  runPriceRadarAgent();
  renderPriceTrends();
  renderBuyers();
  renderStaffDashboard();
  renderOfflineSyncCenter();
});

// --- PWA Setup ---
function initPWA() {
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('./sw.js')
      .then(reg => console.log('Service Worker registered successfully with scope:', reg.scope))
      .catch(err => console.error('Service Worker registration failed:', err));
  }

  window.addEventListener('beforeinstallprompt', e => {
    e.preventDefault();
    deferredPrompt = e;
    const banner = document.getElementById('install-banner');
    if (banner) banner.classList.add('active');
  });

  const installBtn = document.getElementById('install-btn');
  if (installBtn) {
    installBtn.addEventListener('click', () => {
      if (!deferredPrompt) return;
      deferredPrompt.prompt();
      deferredPrompt.userChoice.then(choiceResult => {
        if (choiceResult.outcome === 'accepted') {
          console.log('User accepted install prompt');
        }
        document.getElementById('install-banner').classList.remove('active');
        deferredPrompt = null;
      });
    });
  }
}

// --- Database Manager (LocalStorage) ---
function initDatabase() {
  if (!localStorage.getItem('agrirada_prices')) {
    localStorage.setItem('agrirada_prices', JSON.stringify(DEFAULT_PRICES));
  }
  if (!localStorage.getItem('agrirada_buyers')) {
    localStorage.setItem('agrirada_buyers', JSON.stringify(DEFAULT_BUYERS));
  }
  if (!localStorage.getItem('agrirada_inquiries')) {
    localStorage.setItem('agrirada_inquiries', JSON.stringify([]));
  }
  if (!localStorage.getItem('agrirada_sync_time')) {
    localStorage.setItem('agrirada_sync_time', databaseSyncTime);
  }
  if (localStorage.getItem('agrirada_user')) {
    currentUser = JSON.parse(localStorage.getItem('agrirada_user'));
    updateAuthUI();
  }
  if (localStorage.getItem('agrirada_lang')) {
    currentLanguage = localStorage.getItem('agrirada_lang');
    updateLanguageUI();
  }

  prices = JSON.parse(localStorage.getItem('agrirada_prices'));
  buyers = JSON.parse(localStorage.getItem('agrirada_buyers'));
  inquiries = JSON.parse(localStorage.getItem('agrirada_inquiries'));
  databaseSyncTime = localStorage.getItem('agrirada_sync_time');
}

function saveDatabase(type) {
  if (type === 'prices') {
    localStorage.setItem('agrirada_prices', JSON.stringify(prices));
  } else if (type === 'buyers') {
    localStorage.setItem('agrirada_buyers', JSON.stringify(buyers));
  } else if (type === 'inquiries') {
    localStorage.setItem('agrirada_inquiries', JSON.stringify(inquiries));
  }
  databaseSyncTime = new Date().toISOString();
  localStorage.setItem('agrirada_sync_time', databaseSyncTime);
  
  // Re-run dependencies
  runPriceRadarAgent();
  renderPriceTrends();
  renderBuyers();
  renderStaffDashboard();
  renderOfflineSyncCenter();
}

// --- Navigation Controller ---
function switchTab(tabId) {
  currentTab = tabId;
  document.querySelectorAll('.view').forEach(view => view.classList.remove('active'));
  document.querySelectorAll('.nav-tab').forEach(tab => tab.classList.remove('active'));

  const activeView = document.getElementById(`view-${tabId}`);
  const activeTab = document.getElementById(`tab-${tabId}`);
  if (activeView) activeView.classList.add('active');
  if (activeTab) activeTab.classList.add('active');

  // Trigger agent refreshes depending on page entry
  if (tabId === 'prices') {
    runPriceRadarAgent();
  }
}

// --- Event Listeners Setup ---
function setupEventListeners() {
  // Navigation Tabs
  document.querySelectorAll('.nav-tab').forEach(tab => {
    tab.addEventListener('click', () => {
      const tabId = tab.id.replace('tab-', '');
      switchTab(tabId);
    });
  });

  // Menu items on Landing
  document.getElementById('menu-prices').addEventListener('click', () => switchTab('prices'));
  document.getElementById('menu-compare').addEventListener('click', () => switchTab('compare'));
  document.getElementById('menu-buyers').addEventListener('click', () => switchTab('buyers'));
  document.getElementById('menu-sync').addEventListener('click', () => switchTab('sync'));
  document.getElementById('logo-nav').addEventListener('click', () => switchTab('landing'));

  // Language Toggle
  document.getElementById('lang-toggle').addEventListener('click', toggleLanguage);

  // Modals Open/Close
  setupModal('auth-btn', 'auth-modal', 'btn-close-auth');
  setupModal('btn-privacy', 'privacy-modal', 'btn-close-privacy');
  setupModal('btn-ussd-help', 'ussd-modal', 'btn-close-ussd');
  
  // Calculator submit
  document.getElementById('btn-calculate').addEventListener('click', calculateBestMarket);

  // Search filter prices
  document.getElementById('filter-county').addEventListener('change', () => {
    renderPriceTrends();
    runPriceRadarAgent();
  });

  // Buyer quantity filter
  document.getElementById('buyer-user-qty').addEventListener('input', renderBuyers);

  // Authentication Submission
  document.getElementById('btn-auth-submit').addEventListener('click', handleLogin);
  document.getElementById('btn-logout').addEventListener('click', handleLogout);

  // Staff Submit Actions
  document.getElementById('btn-save-price').addEventListener('click', handleAddPriceRecord);
  document.getElementById('btn-save-buyer').addEventListener('click', handleAddBuyerDemand);

  // Offline Sync Actions
  document.getElementById('btn-sync-now').addEventListener('click', forceManualSync);
  document.getElementById('btn-clear-cache').addEventListener('click', clearLocalCache);

  // Privacy Actions (TRACK/OASIS)
  document.getElementById('btn-pause-data').addEventListener('click', () => {
    alert(currentLanguage === 'EN' ? "Usage analytics have been paused." : "Takwimu za matumizi zimesitishwa.");
  });
  document.getElementById('btn-delete-data').addEventListener('click', () => {
    if (confirm(currentLanguage === 'EN' ? "Delete all your saved preferences and history?" : "Futa chaguzi zako zote zilizohifadhiwa na historia?")) {
      localStorage.clear();
      currentUser = null;
      prices = [];
      buyers = [];
      inquiries = [];
      initDatabase();
      updateAuthUI();
      switchTab('landing');
      alert(currentLanguage === 'EN' ? "Your data has been permanently deleted." : "Data yako imefutwa kabisa.");
    }
  });

  // Close Buyer Inquiry Modal
  document.getElementById('btn-close-buyer-modal').addEventListener('click', () => {
    document.getElementById('buyer-modal').style.display = 'none';
  });
  document.getElementById('btn-submit-inquiry').addEventListener('click', submitBuyerInquiry);

  // Online / Offline Listeners
  window.addEventListener('online', updateNetworkStatus);
  window.addEventListener('offline', updateNetworkStatus);
}

function setupModal(triggerId, modalId, closeId) {
  const trigger = document.getElementById(triggerId);
  const modal = document.getElementById(modalId);
  const close = document.getElementById(closeId);

  if (trigger && modal && close) {
    trigger.addEventListener('click', () => {
      modal.style.display = 'flex';
      // Load user details if they exist in auth modal
      if (modalId === 'auth-modal') {
        if (currentUser) {
          document.getElementById('auth-form').style.display = 'none';
          document.getElementById('auth-user-profile').style.display = 'flex';
          document.getElementById('logged-in-phone-text').textContent = anonymizePhone(currentUser.phone);
          document.getElementById('logged-in-county-text').textContent = currentUser.county;
        } else {
          document.getElementById('auth-form').style.display = 'flex';
          document.getElementById('auth-user-profile').style.display = 'none';
        }
      }
    });

    close.addEventListener('click', () => modal.style.display = 'none');
    modal.addEventListener('click', e => {
      if (e.target === modal) modal.style.display = 'none';
    });
  }
}

// --- Network status handler ---
function updateNetworkStatus() {
  const netBadge = document.getElementById('net-badge');
  const netText = document.getElementById('net-text');
  const offlineWarning = document.getElementById('offline-warning');
  const offlineTimeText = document.getElementById('offline-time-text');

  const isOnline = navigator.onLine;

  if (isOnline) {
    netBadge.className = 'network-badge online';
    netText.textContent = currentLanguage === 'EN' ? 'Online Mode' : 'Upo Mtandaoni';
    offlineWarning.classList.remove('active');
    
    // Sync any pending items
    syncOfflineInquiries();
  } else {
    netBadge.className = 'network-badge offline';
    netText.textContent = currentLanguage === 'EN' ? 'Offline Mode' : 'Nje ya Mtandao';
    offlineWarning.classList.add('active');

    const formattedTime = new Date(databaseSyncTime).toLocaleString(
      currentLanguage === 'EN' ? 'en-US' : 'sw-KE',
      { dateStyle: 'medium', timeStyle: 'short' }
    );
    
    if (currentLanguage === 'EN') {
      offlineTimeText.textContent = `Offline mode: using last saved market data. Last updated: ${formattedTime}. Prices may have changed.`;
    } else {
      offlineTimeText.textContent = `Njia ya nje ya mtandao: unatumia bei za mwisho. Ilisasishwa: ${formattedTime}. Huenda bei zimebadilika.`;
    }
  }

  // Update layout status displays
  renderOfflineSyncCenter();
}

// --- Bilingual Translation Engine ---
function toggleLanguage() {
  currentLanguage = currentLanguage === 'EN' ? 'SW' : 'EN';
  localStorage.setItem('agrirada_lang', currentLanguage);
  updateLanguageUI();
}

function updateLanguageUI() {
  const toggleBtn = document.getElementById('lang-toggle');
  toggleBtn.textContent = currentLanguage === 'EN' ? 'KISWAHILI' : 'ENGLISH';
  toggleBtn.ariaLabel = currentLanguage === 'EN' ? 'Toggle language to Swahili' : 'Badilisha lugha kuwa Kiingereza';

  // Find all elements with translation tags
  document.querySelectorAll('[data-en]').forEach(el => {
    const textEN = el.getAttribute('data-en');
    const textSW = el.getAttribute('data-sw');
    
    if (el.tagName === 'INPUT' && el.placeholder) {
      el.placeholder = currentLanguage === 'EN' ? textEN : textSW;
    } else {
      el.textContent = currentLanguage === 'EN' ? textEN : textSW;
    }
  });

  // Re-run dynamic renders to adopt language switch
  updateNetworkStatus();
  runPriceRadarAgent();
  renderPriceTrends();
  renderBuyers();
  renderStaffDashboard();
  renderOfflineSyncCenter();
}

// --- Farmer Authentication ---
function handleLogin() {
  const phoneInput = document.getElementById('auth-phone');
  const countySelect = document.getElementById('auth-county');
  const consentCheck = document.getElementById('auth-consent');

  if (!phoneInput.checkValidity() || !consentCheck.checked) {
    alert(currentLanguage === 'EN' ? "Please enter a valid phone number and accept the consent checkbox." : "Tafadhali weka nambari ya simu na ukubali sheria ya idhini.");
    return;
  }

  currentUser = {
    phone: phoneInput.value,
    county: countySelect.value,
    lang: currentLanguage
  };

  localStorage.setItem('agrirada_user', JSON.stringify(currentUser));
  updateAuthUI();

  // Populate calculator settings automatically
  document.getElementById('calc-county').value = currentUser.county;

  document.getElementById('auth-modal').style.display = 'none';
  alert(currentLanguage === 'EN' ? "Preferences saved successfully!" : "Chaguzi zako zimehifadhiwa!");
}

function handleLogout() {
  currentUser = null;
  localStorage.removeItem('agrirada_user');
  updateAuthUI();
  document.getElementById('auth-modal').style.display = 'none';
}

function updateAuthUI() {
  const authBtn = document.getElementById('auth-btn');
  if (currentUser) {
    authBtn.textContent = '✅';
    authBtn.style.border = '2px solid var(--primary)';
  } else {
    authBtn.textContent = '👤';
    authBtn.style.border = 'none';
  }
}

// --- Bounded Agent 1: Price Radar Agent ---
function runPriceRadarAgent() {
  const filterCounty = document.getElementById('filter-county').value;
  const radarText = document.getElementById('radar-agent-text');
  
  // Filter mock prices based on chosen county
  const localPrices = filterCounty === 'all' 
    ? prices 
    : prices.filter(p => p.county.toLowerCase() === filterCounty.toLowerCase());

  if (localPrices.length === 0) {
    radarText.textContent = currentLanguage === 'EN' 
      ? `No price entries currently logged for ${filterCounty}. Please check other counties.`
      : `Hakuna bei iliyorekodiwa kwa sasa kwa Kaunti ya ${filterCounty}. Tafadhali angalia kaunti nyingine.`;
    return;
  }

  // Calculate trends
  const risingCount = localPrices.filter(p => p.trend === 'Rising').length;
  const fallingCount = localPrices.filter(p => p.trend === 'Falling').length;
  
  let advisoryEN = "";
  let advisorySW = "";

  const timeDiffHours = (new Date() - new Date(databaseSyncTime)) / (1000 * 60 * 60);
  const dataOutdated = timeDiffHours > 48;

  if (dataOutdated) {
    advisoryEN += "⚠️ DATA IS OUTDATED (>48 HOURS). Expected price trends may differ significantly. Check with neighbors or brokers locally before agreeing sales.\n\n";
    advisorySW += "⚠️ DATA HAIJASASISHWA (>MASAA 48). Mielekeo ya bei inaweza kuwa tofauti. Wasiliana na majirani au dalali wa eneo lako kabla ya kuuza.\n\n";
  }

  if (risingCount > fallingCount) {
    advisoryEN += `Overall potato prices in ${filterCounty === 'all' ? 'monitored markets' : filterCounty} show a Rising ↗ trend. Average price is KES ${calculateAveragePrice(localPrices)}/kg. Recommending comparison with Nairobi and Kisumu markets for optimal net returns.`;
    advisorySW += `Bei ya viazi katika masoko ya ${filterCounty === 'all' ? 'yaliyosajiliwa' : filterCounty} inaelekea Kupanda ↗. Wastani wa bei ni KES ${calculateAveragePrice(localPrices)}/kg. Tunapendekeza kulinganisha na soko la Nairobi na Kisumu ili kupata faida ya juu.`;
  } else if (fallingCount > risingCount) {
    advisoryEN += `Caution: potato prices show a Falling ↘ trend in ${filterCounty === 'all' ? 'monitored markets' : filterCounty}. Average price has decreased to KES ${calculateAveragePrice(localPrices)}/kg. Consider delayed harvesting or local direct buyer aggregation options.`;
    advisorySW += `Angalizo: Bei ya viazi inashuka ↘ katika masoko ya ${filterCounty === 'all' ? 'yaliyosajiliwa' : filterCounty}. Wastani wa bei umepungua hadi KES ${calculateAveragePrice(localPrices)}/kg. Fikiria kuchelewesha uvunaji au kuungana na wengine kuuzia wanunuzi wa karibu.`;
  } else {
    advisoryEN += `Potato markets in ${filterCounty === 'all' ? 'monitored regions' : filterCounty} are Stable ➔. Average market price is KES ${calculateAveragePrice(localPrices)}/kg. Enter your harvest details in the comparison calculator to check net profits.`;
    advisorySW += `Masoko ya viazi katika maeneo ya ${filterCounty === 'all' ? 'yaliyosajiliwa' : filterCounty} yametulia ➔. Wastani wa bei ya soko ni KES ${calculateAveragePrice(localPrices)}/kg. Weka maelezo ya mavuno yako kwenye kikokotoo ili kukagua faida.`;
  }

  radarText.textContent = currentLanguage === 'EN' ? advisoryEN : advisorySW;
}

function calculateAveragePrice(priceArray) {
  if (priceArray.length === 0) return 0;
  const sum = priceArray.reduce((acc, curr) => acc + curr.price, 0);
  return Math.round(sum / priceArray.length);
}

// --- Render Price Trends Page ---
function renderPriceTrends() {
  const filterCounty = document.getElementById('filter-county').value;
  const listContainer = document.getElementById('price-trends-list');
  const summaryBox = document.getElementById('price-summary-box');
  listContainer.innerHTML = '';

  const filtered = filterCounty === 'all'
    ? prices
    : prices.filter(p => p.county === filterCounty);

  if (filtered.length === 0) {
    listContainer.innerHTML = `<div class="card text-center" data-en="No prices recorded." data-sw="Hakuna bei zilizorekodiwa.">No prices recorded.</div>`;
    summaryBox.textContent = currentLanguage === 'EN' ? "No data available." : "Hakuna data.";
    return;
  }

  filtered.forEach(p => {
    const item = document.createElement('div');
    item.className = 'trend-item';
    
    const percentage = Math.round(((p.price - p.prevPrice) / p.prevPrice) * 100);
    const sign = percentage > 0 ? '+' : '';
    
    let trendBadge = '';
    if (p.trend === 'Rising') {
      trendBadge = `<span class="badge badge-rising">${currentLanguage === 'EN' ? 'Rising ↗' : 'Inapanda ↗'} (${sign}${percentage}%)</span>`;
    } else if (p.trend === 'Falling') {
      trendBadge = `<span class="badge badge-falling">${currentLanguage === 'EN' ? 'Falling ↘' : 'Inashuka ↘'} (${sign}${percentage}%)</span>`;
    } else {
      trendBadge = `<span class="badge badge-stable">${currentLanguage === 'EN' ? 'Stable ➔' : 'Imetulia ➔'} (0%)</span>`;
    }

    const timeDiff = formatTimeAgo(p.lastUpdated);

    item.innerHTML = `
      <div class="trend-info">
        <h4 style="font-size: 1.05rem;">${p.market}</h4>
        <span class="text-muted" style="font-size: 0.75rem;">${currentLanguage === 'EN' ? 'County' : 'Kaunti'}: ${p.county} | ${p.variety}</span>
        <span class="text-muted" style="font-size: 0.7rem;">${currentLanguage === 'EN' ? 'Updated' : 'Ilisasishwa'}: ${timeDiff}</span>
      </div>
      <div class="trend-stats">
        <span class="price-main">KES ${p.price} <span style="font-size: 0.8rem; font-weight: normal;">/kg</span></span>
        ${trendBadge}
      </div>
    `;
    listContainer.appendChild(item);
  });

  // Calculate detailed summary box details
  const maxPriceRecord = filtered.reduce((max, curr) => curr.price > max.price ? curr : max, filtered[0]);
  const minPriceRecord = filtered.reduce((min, curr) => curr.price < min.price ? curr : min, filtered[0]);

  if (currentLanguage === 'EN') {
    summaryBox.innerHTML = `Based on displayed data, <strong>${maxPriceRecord.market}</strong> offers the highest base price of <strong>KES ${maxPriceRecord.price}/kg</strong> (${maxPriceRecord.variety}). The lowest base price is in <strong>${minPriceRecord.market}</strong> at <strong>KES ${minPriceRecord.price}/kg</strong>. Note that transport and handling fees are not factored in here; use the **Compare Markets** tab to calculate net returns.`;
  } else {
    summaryBox.innerHTML = `Kulingana na data iliyoonyeshwa, soko la <strong>${maxPriceRecord.market}</strong> linatoa bei ya juu zaidi ya <strong>KES ${maxPriceRecord.price}/kg</strong> (${maxPriceRecord.variety}). Bei ya chini kabisa iko <strong>${minPriceRecord.market}</strong> ikiwa ni <strong>KES ${minPriceRecord.price}/kg</strong>. Kumbuka kuwa gharama za usafiri na soko hazijawekwa hapa; tumia tab ya **Linganisha Masoko** kukokotoa faida halisi.`;
  }
}

// --- Market Comparison Logic ---
function calculateBestMarket() {
  const quantityInput = document.getElementById('calc-quantity');
  const transportInput = document.getElementById('calc-transport');
  const marketCostInput = document.getElementById('calc-market-cost');
  const countySelect = document.getElementById('calc-county');
  const varietySelect = document.getElementById('calc-variety');

  if (!quantityInput.checkValidity() || !transportInput.checkValidity() || !marketCostInput.checkValidity()) {
    alert(currentLanguage === 'EN' ? "Please fill in all calculator fields." : "Tafadhali jaza nafasi zote za kikokotoo.");
    return;
  }

  const quantity = parseFloat(quantityInput.value);
  const transportCost = parseFloat(transportInput.value);
  const marketCost = parseFloat(marketCostInput.value);
  const selectedCounty = countySelect.value;
  const selectedVariety = varietySelect.value;

  const resultsCard = document.getElementById('compare-results-card');
  const resultsBody = document.getElementById('compare-results-body');
  const recommendationBox = document.getElementById('comparison-recommendation');

  resultsBody.innerHTML = '';
  resultsCard.style.display = 'block';

  // Group prices by unique market to compare
  // Since we have multiple records, filter by variety if possible, otherwise fall back to matching market name.
  let targetPrices = prices.filter(p => p.variety === selectedVariety);
  if (targetPrices.length === 0) {
    targetPrices = prices; // fallback
  }

  // Extract unique markets from database
  const uniqueMarkets = [...new Set(prices.map(p => p.market))];
  
  let marketComparisons = [];

  uniqueMarkets.forEach(m => {
    // Find matching price record for this market
    const record = targetPrices.find(p => p.market === m) || prices.find(p => p.market === m);
    if (!record) return;

    // Estimate costs: Nairobi might have higher transport costs depending on production county
    // Let's create a realistic transport multiplier based on proximity
    let estTransport = transportCost;
    if (selectedCounty === 'Nyandarua') {
      if (m === 'Nairobi') estTransport = transportCost * 1.0;
      else if (m === 'Mombasa') estTransport = transportCost * 2.8;
      else if (m === 'Nakuru') estTransport = transportCost * 0.7;
      else estTransport = transportCost * 1.5;
    } else if (selectedCounty === 'Meru') {
      if (m === 'Nairobi') estTransport = transportCost * 1.2;
      else if (m === 'Mombasa') estTransport = transportCost * 2.2;
      else if (m === 'Karatina/Nyeri') estTransport = transportCost * 0.6;
      else estTransport = transportCost * 1.8;
    } else { // nakuru / other
      if (m === 'Nakuru') estTransport = transportCost * 0.5;
      else if (m === 'Nairobi') estTransport = transportCost * 1.1;
      else if (m === 'Mombasa') estTransport = transportCost * 2.6;
      else estTransport = transportCost * 1.2;
    }

    estTransport = Math.round(estTransport);

    const grossValue = quantity * record.price;
    const totalCosts = estTransport + marketCost;
    const netReturn = grossValue - totalCosts;

    marketComparisons.push({
      market: m,
      price: record.price,
      grossValue: grossValue,
      costs: totalCosts,
      netReturn: netReturn
    });
  });

  // Sort by net return descending
  marketComparisons.sort((a, b) => b.netReturn - a.netReturn);
  const best = marketComparisons[0];

  marketComparisons.forEach(comp => {
    const isBest = comp.market === best.market;
    const row = document.createElement('tr');
    if (isBest) row.className = 'best-option';

    row.innerHTML = `
      <td>${comp.market} ${isBest ? '⭐' : ''}</td>
      <td>${comp.price}</td>
      <td>${comp.grossValue.toLocaleString()}</td>
      <td>${comp.costs.toLocaleString()}</td>
      <td style="color: ${comp.netReturn >= 0 ? 'inherit' : 'var(--color-falling)'}">${comp.netReturn.toLocaleString()}</td>
    `;
    resultsBody.appendChild(row);
  });

  // Recommendation message
  let warningMessage = "";
  const costPercentage = (best.costs / best.grossValue) * 100;
  if (costPercentage > 40) {
    warningMessage = currentLanguage === 'EN' 
      ? " ⚠️ ALERT: Transport & market fees consume more than 40% of gross value. Consider aggregate shipping with neighboring farmers to cut costs."
      : " ⚠️ ANGALIZO: Gharama za usafiri na soko zinachukua zaidi ya 40% ya mauzo yako. Fikiria kusafirisha mazao pamoja na majirani ili kupunguza gharama.";
  }

  if (best.netReturn <= 0) {
    recommendationBox.innerHTML = currentLanguage === 'EN'
      ? `<strong>Risk Alert!</strong> Expected returns are negative across all markets. Selling now may result in financial loss. Consider storage, local feeding, or direct contract buyer match.`
      : `<strong>Angalizo la Hatari!</strong> Mapato yanayotarajiwa ni hasi katika masoko yote. Kuuza sasa kunaweza kusababisha hasara. Fikiria kuhifadhi au kuuza kwa mkataba wa moja kwa moja.`;
  } else {
    recommendationBox.innerHTML = currentLanguage === 'EN'
      ? `Based on your quantity of <strong>${quantity.toLocaleString()}kg</strong>, <strong>${best.market}</strong> provides the highest estimated net return of <strong>KES ${best.netReturn.toLocaleString()}</strong>, despite other markets having different base prices. This accounts for estimated local transport multipliers.${warningMessage}`
      : `Kulingana na kiasi chako cha kilo <strong>${quantity.toLocaleString()}</strong>, soko la <strong>${best.market}</strong> linatoa faida halisi ya juu zaidi ya <strong>KES ${best.netReturn.toLocaleString()}</strong> baada ya kuondoa gharama. Hii imejumuisha gharama za kusafiri katika kaunti husika.${warningMessage}`;
  }

  // Smooth scroll to results
  resultsCard.scrollIntoView({ behavior: 'smooth' });
}

// --- Bounded Agent 2: Buyer Match Agent & Render Buyers ---
function renderBuyers() {
  const listContainer = document.getElementById('buyers-list');
  const userQtyInput = document.getElementById('buyer-user-qty');
  const userQty = parseFloat(userQtyInput.value) || 0;

  listContainer.innerHTML = '';

  buyers.forEach((b, idx) => {
    const card = document.createElement('div');
    card.className = 'card';
    
    // Safety check status
    const verifiedBadge = b.verified
      ? `<span class="badge badge-verified">${currentLanguage === 'EN' ? '✓ Verified Buyer' : '✓ Mnunuzi Aliyeidhinishwa'}</span>`
      : `<span class="badge badge-alert">${currentLanguage === 'EN' ? '⚠️ Unverified Buyer' : '⚠️ Mnunuzi Hajathibitishwa'}</span>`;

    // Aggregation advice logic (Buyer Match Agent)
    let matchAdvice = '';
    
    if (userQty === 0) {
      matchAdvice = `<p class="text-muted" style="font-size: 0.8rem;" data-en="Enter your potato quantity above to check compatibility." data-sw="Weka kiasi cha viazi vyako juu ili kuona uoanifu.">Enter your potato quantity above to check compatibility.</p>`;
    } else if (userQty >= b.qtyNeeded) {
      matchAdvice = `
        <div style="background-color: var(--bg-rising); color: var(--color-rising); padding: 8px; border-radius: var(--border-radius-sm); font-size: 0.8rem; font-weight: 600;">
          🎉 ${currentLanguage === 'EN' ? 'Match Found! You meet the entire buyer demand.' : 'Uoanifu Umepatikana! Unakidhi mahitaji yote ya mnunuzi.'}
        </div>
      `;
    } else if (userQty >= b.minQty) {
      const remainingNeeded = b.qtyNeeded - userQty;
      matchAdvice = `
        <div style="background-color: var(--bg-stable); color: var(--color-stable); padding: 8px; border-radius: var(--border-radius-sm); font-size: 0.8rem; font-weight: 600; display: flex; flex-direction: column; gap: 4px;">
          <span>👍 ${currentLanguage === 'EN' ? 'Minimum Met! Ready to supply part of demand.' : 'Kiwango cha Chini Kimefikiwa! Tayari kusambaza kiasi fulani.'}</span>
          <span style="font-weight: normal; font-size: 0.75rem; color: var(--text-muted);">
            ${currentLanguage === 'EN' ? `Buyer wants ${remainingNeeded.toLocaleString()}kg more. Suggest aggregating with cooperative neighbors.` : `Mnunuzi bado anahitaji kilo ${remainingNeeded.toLocaleString()}. Pendekezo: Ungana na majirani.`}
          </span>
        </div>
      `;
    } else {
      const shortBy = b.minQty - userQty;
      matchAdvice = `
        <div style="background-color: var(--bg-alert); color: var(--color-alert); padding: 8px; border-radius: var(--border-radius-sm); font-size: 0.8rem; display: flex; flex-direction: column; gap: 4px;">
          <strong>⚠️ ${currentLanguage === 'EN' ? 'Quantity Too Small' : 'Kiwango Ni Kidogo Mno'}</strong>
          <span style="font-size: 0.75rem; color: var(--text-muted);">
            ${currentLanguage === 'EN' ? `You are short of the minimum supply by ${shortBy.toLocaleString()}kg. Coordinate with your local farmers group to compile a combined supply.` : `Umekosa kilo ${shortBy.toLocaleString()} kufikia kiwango cha chini. Wasiliana na chama chako cha wakulima ili kuchanganya mazao.`}
          </span>
        </div>
      `;
    }

    card.innerHTML = `
      <div class="card-title-row">
        <h3 style="font-size: 1.1rem;">${b.name}</h3>
        ${verifiedBadge}
      </div>
      <div style="font-size: 0.85rem; display: grid; grid-template-columns: 1fr 1fr; gap: 8px;">
        <p><strong>${currentLanguage === 'EN' ? 'Type' : 'Aina'}:</strong> ${b.type}</p>
        <p><strong>${currentLanguage === 'EN' ? 'Location' : 'Eneo'}:</strong> ${b.location}</p>
        <p><strong>${currentLanguage === 'EN' ? 'Needed' : 'Inahitajika'}:</strong> ${b.qtyNeeded.toLocaleString()} kg</p>
        <p><strong>${currentLanguage === 'EN' ? 'Min Supply' : 'Kima cha Chini'}:</strong> ${b.minQty.toLocaleString()} kg</p>
        <p><strong>${currentLanguage === 'EN' ? 'Deadline' : 'Siku Zilizobaki'}:</strong> ${b.deadlineDays} ${currentLanguage === 'EN' ? 'days' : 'siku'}</p>
        <p><strong>${currentLanguage === 'EN' ? 'Quality' : 'Ubora'}:</strong> ${b.quality}</p>
      </div>
      
      ${matchAdvice}

      <button class="btn btn-secondary btn-sm" onclick="openBuyerInquiryModal(${idx})" style="margin-top: 6px;" data-en="Submit Sell Inquiry" data-sw="Tuma Swali la Kuuza">Submit Sell Inquiry</button>
    `;
    listContainer.appendChild(card);
  });
}

// --- Buyer Inquiry & Queue System ---
window.openBuyerInquiryModal = function(buyerIndex) {
  const selectedBuyer = buyers[buyerIndex];
  if (!selectedBuyer) return;

  document.getElementById('inquiry-buyer-idx').value = buyerIndex;
  document.getElementById('inquiry-buyer-name').textContent = selectedBuyer.name;
  document.getElementById('inquiry-buyer-location').textContent = selectedBuyer.location;
  document.getElementById('inquiry-buyer-qty').textContent = `${selectedBuyer.qtyNeeded.toLocaleString()} kg`;
  
  // Auto fill quantity if farmer had entered it on buyer page
  const userQtyVal = document.getElementById('buyer-user-qty').value;
  document.getElementById('inquiry-qty').value = userQtyVal || "";

  // Auto fill phone if logged in
  if (currentUser) {
    document.getElementById('inquiry-phone').value = currentUser.phone;
  }

  document.getElementById('buyer-modal').style.display = 'flex';
};

function submitBuyerInquiry() {
  const buyerIdx = document.getElementById('inquiry-buyer-idx').value;
  const phone = document.getElementById('inquiry-phone').value;
  const qty = parseFloat(document.getElementById('inquiry-qty').value);
  const consent = document.getElementById('inquiry-consent').checked;

  if (!phone || !qty || !consent) {
    alert(currentLanguage === 'EN' ? "Please fill all details and check consent." : "Tafadhali jaza maelezo na ukubali sheria.");
    return;
  }

  const selectedBuyer = buyers[buyerIdx];
  const newInquiry = {
    id: Date.now(),
    buyerName: selectedBuyer.name,
    buyerId: selectedBuyer.id,
    farmerPhone: phone,
    farmerQty: qty,
    timestamp: new Date().toISOString(),
    synced: navigator.onLine
  };

  inquiries.push(newInquiry);
  saveDatabase('inquiries');

  // Trigger Human Review Flagging checks (OASIS rules)
  runSafetyFlagCheck(newInquiry, selectedBuyer);

  document.getElementById('buyer-modal').style.display = 'none';

  if (navigator.onLine) {
    alert(currentLanguage === 'EN' ? "Inquiry submitted successfully! Buyer Match Agent will review details." : "Swali lako limetumwa kikamilifu! Wakala wa Kulinganisha atakagua maelezo.");
  } else {
    alert(currentLanguage === 'EN' ? "Offline mode: inquiry queued locally. It will auto-sync once internet returns." : "Njia ya nje ya mtandao: swali lako limehifadhiwa kwenye simu na litajisawazisha mtandao ukirudi.");
  }

  renderOfflineSyncCenter();
}

// --- Sync Manager ---
function syncOfflineInquiries() {
  let hasUnsynced = false;
  inquiries.forEach(inq => {
    if (!inq.synced) {
      inq.synced = true;
      hasUnsynced = true;
    }
  });

  if (hasUnsynced) {
    saveDatabase('inquiries');
    console.log('[Sync Engine] Offline queue synced successfully.');
  }
}

function forceManualSync() {
  const syncBtn = document.getElementById('btn-sync-now');
  syncBtn.textContent = currentLanguage === 'EN' ? "Syncing..." : "Kusawazisha...";
  syncBtn.disabled = true;

  setTimeout(() => {
    databaseSyncTime = new Date().toISOString();
    localStorage.setItem('agrirada_sync_time', databaseSyncTime);
    
    // If online, sync inquiries
    if (navigator.onLine) {
      syncOfflineInquiries();
    }

    syncBtn.textContent = currentLanguage === 'EN' ? "Sync Data Now" : "Leta Data Sasa";
    syncBtn.disabled = false;

    updateNetworkStatus();
    runPriceRadarAgent();
    renderPriceTrends();
    renderBuyers();
    renderStaffDashboard();
    renderOfflineSyncCenter();

    alert(currentLanguage === 'EN' ? "Synchronization complete!" : "Kusawazisha kumekamilika!");
  }, 1000);
}

function clearLocalCache() {
  if (confirm(currentLanguage === 'EN' ? "Clear local database? You will lose unsynced inquiries." : "Futa hifadhi ya ndani? Utapoteza maswali ambayo hayajasawazishwa.")) {
    localStorage.removeItem('agrirada_prices');
    localStorage.removeItem('agrirada_buyers');
    localStorage.removeItem('agrirada_inquiries');
    initDatabase();
    alert(currentLanguage === 'EN' ? "Local cache cleared. Restored defaults." : "Hifadhi imefutwa. Maelezo ya awali yamerejeshwa.");
  }
}

// --- Render Offline/Sync Page ---
function renderOfflineSyncCenter() {
  const syncTitle = document.getElementById('sync-status-title');
  const syncDetails = document.getElementById('sync-status-details');
  const syncIcon = document.getElementById('sync-icon-display');
  const inquiryList = document.getElementById('offline-inquiry-list');

  inquiryList.innerHTML = '';

  const timeDiff = formatTimeAgo(databaseSyncTime);
  syncDetails.textContent = `${currentLanguage === 'EN' ? 'Last database refresh' : 'Kusawazisha mara ya mwisho'}: ${timeDiff}`;

  if (navigator.onLine) {
    syncTitle.textContent = currentLanguage === 'EN' ? "Connected: System Synced" : "Umeunganishwa: Mfumo Uko Sawa";
    syncIcon.style.color = 'var(--primary)';
  } else {
    syncTitle.textContent = currentLanguage === 'EN' ? "Disconnected: Offline Mode" : "Umetengwa: Njia ya Nje ya Mtandao";
    syncIcon.style.color = 'var(--color-alert)';
  }

  const unsynced = inquiries.filter(i => !i.synced);
  if (unsynced.length === 0) {
    inquiryList.innerHTML = `<p style="font-size: 0.85rem; font-style: italic; color: var(--text-muted); text-align: center;" data-en="No pending offline inquiries." data-sw="Hakuna maswali yanayosubiri kutumwa.">No pending offline inquiries.</p>`;
  } else {
    unsynced.forEach(inq => {
      const div = document.createElement('div');
      div.className = 'review-item';
      div.style.backgroundColor = 'var(--bg-alert)';
      div.style.borderColor = 'var(--accent-dark)';
      div.innerHTML = `
        <strong>${inq.buyerName}</strong>
        <p style="margin-top: 4px;">${currentLanguage === 'EN' ? 'Supply Offer' : 'Kiasi cha kuuza'}: ${inq.farmerQty.toLocaleString()} kg</p>
        <p style="font-size: 0.75rem; color: var(--text-muted); margin-top: 2px;">${currentLanguage === 'EN' ? 'Queued' : 'Imehifadhiwa'}: ${new Date(inq.timestamp).toLocaleTimeString()}</p>
      `;
      inquiryList.appendChild(div);
    });
  }
}

// --- Safety & AI Safari Framework: Human Review System ---
const HUMAN_REVIEWS_KEY = 'agrirada_reviews';

function getHumanReviews() {
  if (!localStorage.getItem(HUMAN_REVIEWS_KEY)) {
    // Generate default human reviews for initial mock dashboard
    const initialReviews = [
      { id: 101, type: 'Large buyer demand', message: 'Buyer "Naivasha Aggregation Union" requested 12,000kg (>5,000kg limit). Verify supplier capacity.', status: 'Pending Review', timestamp: new Date().toISOString() },
      { id: 102, type: 'Unverified Buyer Inquiry', message: 'Farmer submitted sell inquiry to unverified buyer "Alliance High School Canteen". Review buyer legitimacy.', status: 'Pending Review', timestamp: new Date().toISOString() },
      { id: 103, type: 'Extreme Price Shift', message: 'Mombasa market price recorded 58 KES/kg, a 28% increase (>20% limit). Verify for mock price manipulation.', status: 'Pending Review', timestamp: new Date().toISOString() }
    ];
    localStorage.setItem(HUMAN_REVIEWS_KEY, JSON.stringify(initialReviews));
  }
  return JSON.parse(localStorage.getItem(HUMAN_REVIEWS_KEY));
}

function runSafetyFlagCheck(inquiry, buyer) {
  const reviews = getHumanReviews();
  let triggers = [];

  // Check 1: Buyer is unverified
  if (!buyer.verified) {
    triggers.push({
      type: 'Unverified Buyer Inquiry',
      message: `Farmer (phone anonymized) submitted selling interest of ${inquiry.farmerQty}kg to unverified buyer "${buyer.name}".`
    });
  }

  // Check 2: Buyer demand is above 5000kg
  if (buyer.qtyNeeded > 5000) {
    triggers.push({
      type: 'Large buyer demand',
      message: `Buyer "${buyer.name}" has a large capacity request of ${buyer.qtyNeeded}kg. Farmer inquiry of ${inquiry.farmerQty}kg may require aggregation.`
    });
  }

  // Check 3: Farmer data incomplete (no preferred county)
  if (!currentUser) {
    triggers.push({
      type: 'Farmer data incomplete',
      message: `Inquiry submitted anonymously by farmer. Aggregation support cannot target local county cooperatives.`
    });
  }

  // Check 4: Offline data older than 48 hours
  const timeDiffHours = (new Date() - new Date(databaseSyncTime)) / (1000 * 60 * 60);
  if (timeDiffHours > 48) {
    triggers.push({
      type: 'Offline data outdated (>48h)',
      message: `Inquiry submitted while user was using price database older than 48 hours. Confirm prices remain valid.`
    });
  }

  // Check 5: Farmer is close to meeting buyer demand (within 20% margin) and benefits from aggregation
  if (inquiry.farmerQty < buyer.qtyNeeded && inquiry.farmerQty >= (buyer.qtyNeeded * 0.8)) {
    triggers.push({
      type: 'Aggregation Support Candidate',
      message: `Farmer has ${inquiry.farmerQty}kg. Buyer "${buyer.name}" needs ${buyer.qtyNeeded}kg. Farmer is close to full match. Flagged for local aggregation outreach.`
    });
  }

  // Save triggered cases
  triggers.forEach(trig => {
    reviews.push({
      id: Date.now() + Math.random(),
      type: trig.type,
      message: trig.message,
      status: 'Pending Review',
      timestamp: new Date().toISOString()
    });
  });

  localStorage.setItem(HUMAN_REVIEWS_KEY, JSON.stringify(reviews));
  renderStaffDashboard();
}

// Check price shifts on staff addition
function checkPriceSafetyLimits(market, price, oldPrice) {
  const reviews = getHumanReviews();
  const diffPercent = Math.abs(((price - oldPrice) / oldPrice) * 100);
  
  if (diffPercent > 20) {
    reviews.push({
      id: Date.now(),
      type: 'Extreme Price Shift (>20%)',
      message: `Price update for "${market}" changed from ${oldPrice} to ${price} KES/kg (${Math.round(diffPercent)}% shift). Review price validity.`,
      status: 'Pending Review',
      timestamp: new Date().toISOString()
    });
    localStorage.setItem(HUMAN_REVIEWS_KEY, JSON.stringify(reviews));
  }
}

// --- Render Staff Dashboard ---
function renderStaffDashboard() {
  const statRising = document.getElementById('stat-rising-markets');
  const statFalling = document.getElementById('stat-falling-markets');
  const statActive = document.getElementById('stat-active-buyers');
  const statReview = document.getElementById('stat-review-cases');
  const reviewsList = document.getElementById('review-cases-list');

  reviewsList.innerHTML = '';

  // Calculate statistics
  const rising = prices.filter(p => p.trend === 'Rising').length;
  const falling = prices.filter(p => p.trend === 'Falling').length;
  
  statRising.textContent = rising;
  statFalling.textContent = falling;
  statActive.textContent = buyers.length;

  const reviews = getHumanReviews().filter(r => r.status === 'Pending Review');
  statReview.textContent = reviews.length;

  if (reviews.length === 0) {
    reviewsList.innerHTML = `<div class="text-center text-muted" style="font-size: 0.85rem;" data-en="All clean! No safety review alerts flagged." data-sw="Safi kabisa! Hakuna maonyo ya usalama yanayosubiri.">All clean! No safety review alerts flagged.</div>`;
  } else {
    reviews.forEach(r => {
      const item = document.createElement('div');
      item.className = 'review-item';
      item.innerHTML = `
        <div style="display: flex; justify-content: space-between; font-weight: 700; font-size: 0.8rem; color: var(--color-alert);">
          <span>⚠️ ${r.type}</span>
          <span style="font-size: 0.7rem; color: var(--text-muted);">${formatTimeAgo(r.timestamp)}</span>
        </div>
        <p style="margin-top: 4px; line-height: 1.4;">${r.message}</p>
        <button class="btn btn-secondary btn-sm" onclick="dismissReviewCase(${r.id})" style="margin-top: 6px; padding: 4px 8px; font-size: 0.75rem;" data-en="Resolve Alert" data-sw="Suluhisha">Resolve Alert</button>
      `;
      reviewsList.appendChild(item);
    });
  }
}

window.dismissReviewCase = function(id) {
  const reviews = JSON.parse(localStorage.getItem(HUMAN_REVIEWS_KEY)) || [];
  const updated = reviews.map(r => {
    if (r.id === id) r.status = 'Resolved';
    return r;
  });
  localStorage.setItem(HUMAN_REVIEWS_KEY, JSON.stringify(updated));
  renderStaffDashboard();
};

// --- Staff Inputs Handlers ---
function handleAddPriceRecord() {
  const market = document.getElementById('update-market').value;
  const price = parseFloat(document.getElementById('update-price').value);
  const trend = document.getElementById('update-trend').value;

  if (!price || price <= 0) {
    alert(currentLanguage === 'EN' ? "Please enter a valid price." : "Tafadhali weka bei sahihi.");
    return;
  }

  // Find existing record to copy properties (county/variety)
  const existingRecordIndex = prices.findIndex(p => p.market === market);
  let oldPrice = price;

  if (existingRecordIndex !== -1) {
    oldPrice = prices[existingRecordIndex].price;
    prices[existingRecordIndex].price = price;
    prices[existingRecordIndex].trend = trend;
    prices[existingRecordIndex].lastUpdated = new Date().toISOString();
  } else {
    prices.push({
      id: Date.now(),
      market: market,
      county: 'Nyandarua', // default fallback
      variety: 'Shangi',
      price: price,
      prevPrice: price,
      trend: trend,
      lastUpdated: new Date().toISOString()
    });
  }

  // Safety checks
  checkPriceSafetyLimits(market, price, oldPrice);

  saveDatabase('prices');
  document.getElementById('staff-price-form').reset();
  alert(currentLanguage === 'EN' ? "Price updated successfully!" : "Bei imesasishwa!");
}

function handleAddBuyerDemand() {
  const name = document.getElementById('buyer-name').value;
  const location = document.getElementById('buyer-location').value;
  const qty = parseFloat(document.getElementById('buyer-qty').value);
  const minQty = parseFloat(document.getElementById('buyer-min-qty').value);
  const deadline = parseInt(document.getElementById('buyer-deadline').value);
  const quality = document.getElementById('buyer-quality').value;
  const verified = document.getElementById('buyer-verified').value === 'verified';

  if (!name || !location || !qty || !minQty || !deadline || !quality) {
    alert(currentLanguage === 'EN' ? "Please fill in all buyer fields." : "Tafadhali jaza nafasi zote.");
    return;
  }

  buyers.push({
    id: Date.now(),
    name: name,
    type: 'Wholesaler', // default
    location: location,
    qtyNeeded: qty,
    minQty: minQty,
    deadlineDays: deadline,
    quality: quality,
    verified: verified
  });

  saveDatabase('buyers');
  document.getElementById('staff-buyer-form').reset();
  alert(currentLanguage === 'EN' ? "Buyer demand registered!" : "Mahitaji ya mnunuzi yamesajiliwa!");
}

// --- Helpers ---
function anonymizePhone(phone) {
  if (!phone) return '';
  if (phone.length < 7) return '***';
  return phone.slice(0, 3) + '***' + phone.slice(-4);
}

function formatTimeAgo(isoString) {
  const date = new Date(isoString);
  const seconds = Math.floor((new Date() - date) / 1000);
  
  if (seconds < 60) {
    return currentLanguage === 'EN' ? 'Just now' : 'Sasa hivi';
  }
  
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) {
    return currentLanguage === 'EN' ? `${minutes}m ago` : `dakika ${minutes} zilizopita`;
  }
  
  const hours = Math.floor(minutes / 60);
  if (hours < 24) {
    return currentLanguage === 'EN' ? `${hours}h ago` : `masaa ${hours} yaliyopita`;
  }
  
  const days = Math.floor(hours / 24);
  return currentLanguage === 'EN' ? `${days}d ago` : `siku ${days} zilizopita`;
}
