// State Management
let allReleases = [];
let filteredReleases = [];
let currentCategory = 'all';
let searchQuery = '';
let activeTweetData = null;

// DOM Elements
const releaseNotesGrid = document.getElementById('release-notes-grid');
const loader = document.getElementById('loader');
const errorContainer = document.getElementById('error-container');
const errorMessage = document.getElementById('error-message');
const emptyState = document.getElementById('empty-state');
const refreshBtn = document.getElementById('refresh-btn');
const refreshIcon = document.getElementById('refresh-icon');
const retryBtn = document.getElementById('retry-btn');
const searchInput = document.getElementById('search-input');
const clearSearchBtn = document.getElementById('clear-search');
const categoryFilters = document.getElementById('category-filters');

// Modal Elements
const tweetModal = document.getElementById('tweet-modal');
const closeModalBtn = document.getElementById('close-modal-btn');
const cancelTweetBtn = document.getElementById('cancel-tweet-btn');
const postTweetBtn = document.getElementById('post-tweet-btn');
const tweetTextarea = document.getElementById('tweet-textarea');
const charCounter = document.getElementById('char-counter');
const tweetPreviewText = document.getElementById('tweet-preview-text');

// Init
document.addEventListener('DOMContentLoaded', () => {
    fetchReleases();
    setupEventListeners();
});

// Setup Event Listeners
function setupEventListeners() {
    // Refresh feed
    refreshBtn.addEventListener('click', () => fetchReleases(true));
    retryBtn.addEventListener('click', () => fetchReleases(true));
    
    // Search input
    searchInput.addEventListener('input', (e) => {
        searchQuery = e.target.value.toLowerCase().trim();
        toggleClearSearchButton();
        applyFiltersAndSearch();
    });
    
    // Clear search
    clearSearchBtn.addEventListener('click', () => {
        searchInput.value = '';
        searchQuery = '';
        toggleClearSearchButton();
        applyFiltersAndSearch();
        searchInput.focus();
    });
    
    // Category filters
    categoryFilters.addEventListener('click', (e) => {
        const btn = e.target.closest('.filter-btn');
        if (!btn) return;
        
        // Update active class
        document.querySelectorAll('.filter-btn').forEach(f => f.classList.remove('active'));
        btn.classList.add('active');
        
        currentCategory = btn.dataset.category;
        applyFiltersAndSearch();
    });
    
    // Close modal actions
    closeModalBtn.addEventListener('click', closeTweetModal);
    cancelTweetBtn.addEventListener('click', closeTweetModal);
    
    // Close modal on escape key
    document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape' && !tweetModal.classList.contains('hidden')) {
            closeTweetModal();
        }
    });
    
    // Close modal on overlay click
    tweetModal.addEventListener('click', (e) => {
        if (e.target === tweetModal) {
            closeTweetModal();
        }
    });
    
    // Textarea input for character counts and real-time preview
    tweetTextarea.addEventListener('input', updateTweetPreview);
    
    // Post Tweet
    postTweetBtn.addEventListener('click', publishTweet);
}

// Show/hide clear search button
function toggleClearSearchButton() {
    if (searchQuery.length > 0) {
        clearSearchBtn.classList.remove('hidden');
    } else {
        clearSearchBtn.classList.add('hidden');
    }
}

// Fetch releases from Flask API
async function fetchReleases(forceRefresh = false) {
    showLoader();
    hideError();
    hideEmptyState();
    
    const url = `/api/releases${forceRefresh ? '?refresh=true' : ''}`;
    
    try {
        const response = await fetch(url);
        const result = await response.json();
        
        if (result.success) {
            allReleases = result.data;
            applyFiltersAndSearch();
        } else {
            showError(result.error || "Failed to load release notes.");
        }
    } catch (err) {
        showError("Unable to connect to the server. Please verify Flask is running.");
        console.error(err);
    } finally {
        hideLoader();
    }
}

// Apply Category Filter + Search Query
function applyFiltersAndSearch() {
    filteredReleases = allReleases.filter(item => {
        // Filter by Category
        const matchesCategory = currentCategory === 'all' || 
            item.category.toLowerCase() === currentCategory.toLowerCase();
            
        // Filter by Search Query
        const matchesSearch = searchQuery === '' || 
            item.text.toLowerCase().includes(searchQuery) ||
            item.category.toLowerCase().includes(searchQuery) ||
            item.date.toLowerCase().includes(searchQuery);
            
        return matchesCategory && matchesSearch;
    });
    
    renderReleases();
}

// Render releases cards to DOM
function renderReleases() {
    releaseNotesGrid.innerHTML = '';
    
    if (filteredReleases.length === 0) {
        showEmptyState();
        return;
    }
    
    hideEmptyState();
    
    filteredReleases.forEach(item => {
        const card = document.createElement('div');
        const categoryClass = `card-${item.category.toLowerCase()}`;
        card.className = `note-card glass-card ${categoryClass}`;
        
        // Format category name nicely for badge display
        const badgeClass = `badge-${item.category.toLowerCase()}`;
        
        card.innerHTML = `
            <div class="card-inner" style="display: flex; flex-direction: column; height: 100%; justify-content: space-between; gap: 1rem;">
                <div>
                    <div class="card-header">
                        <div class="card-date">
                            <i class="fa-regular fa-calendar-days"></i>
                            <span>${item.date}</span>
                        </div>
                        <span class="badge ${badgeClass}">${item.category}</span>
                    </div>
                    <div class="card-body" style="margin-top: 1rem;">
                        ${item.html}
                    </div>
                </div>
                <div class="card-footer">
                    <button class="card-action-btn btn-tweet-action" data-id="${item.id}">
                        <i class="fa-brands fa-x-twitter"></i>
                        <span>Tweet Update</span>
                    </button>
                </div>
            </div>
        `;
        
        releaseNotesGrid.appendChild(card);
    });
    
    // Add event listeners to Tweet buttons
    document.querySelectorAll('.btn-tweet-action').forEach(btn => {
        btn.addEventListener('click', (e) => {
            const releaseId = e.currentTarget.dataset.id;
            const releaseItem = allReleases.find(item => item.id === releaseId);
            if (releaseItem) {
                openTweetModal(releaseItem);
            }
        });
    });
}

// Generate pre-formatted Tweet body with auto-truncation
function generateTweetDraft(item) {
    const header = `🚀 BigQuery ${item.category} (${item.date}):\n\n`;
    const footer = `\n\nRead more: ${item.link}`;
    
    // Max characters allowed for the body/description description
    const maxBodyLength = 280 - header.length - footer.length;
    
    let bodyText = item.text;
    if (bodyText.length > maxBodyLength) {
        // Truncate cleanly and add ellipses
        bodyText = bodyText.slice(0, maxBodyLength - 3) + "...";
    }
    
    return `${header}${bodyText}${footer}`;
}

// Modal open/close controls
function openTweetModal(item) {
    activeTweetData = item;
    const draftText = generateTweetDraft(item);
    
    tweetTextarea.value = draftText;
    updateTweetPreview();
    
    tweetModal.classList.remove('hidden');
    document.body.style.overflow = 'hidden'; // Lock background scrolling
    tweetTextarea.focus();
}

function closeTweetModal() {
    tweetModal.classList.add('hidden');
    document.body.style.overflow = 'auto'; // Unlock scrolling
    activeTweetData = null;
}

// Live update counter and preview box
function updateTweetPreview() {
    const text = tweetTextarea.value;
    const length = text.length;
    
    charCounter.textContent = `${length} / 280`;
    
    // Character Limit Warning Styles
    if (length > 280) {
        charCounter.className = 'char-counter error';
        postTweetBtn.disabled = true;
    } else if (length > 250) {
        charCounter.className = 'char-counter warning';
        postTweetBtn.disabled = false;
    } else {
        charCounter.className = 'char-counter';
        postTweetBtn.disabled = false;
    }
    
    // Realtime Twitter Mockup Preview
    // Convert links to colored texts for mock UI realism
    let previewHtml = escapeHtml(text);
    previewHtml = previewHtml.replace(/(https?:\/\/[^\s]+)/g, '<span style="color: #1d9bf0;">$1</span>');
    previewHtml = previewHtml.replace(/(#\w+)/g, '<span style="color: #1d9bf0;">$1</span>');
    previewHtml = previewHtml.replace(/(@\w+)/g, '<span style="color: #1d9bf0;">$1</span>');
    tweetPreviewText.innerHTML = previewHtml;
}

// Publish Tweet Web Intent
function publishTweet() {
    const text = tweetTextarea.value;
    if (text.length > 280) return;
    
    const encodedText = encodeURIComponent(text);
    const twitterUrl = `https://twitter.com/intent/tweet?text=${encodedText}`;
    
    window.open(twitterUrl, '_blank', 'noopener,noreferrer');
    closeTweetModal();
}

// Helper utilities for loader/error displays
function showLoader() {
    loader.classList.remove('hidden');
    refreshIcon.classList.add('spinning');
    refreshBtn.disabled = true;
}

function hideLoader() {
    loader.classList.add('hidden');
    refreshIcon.classList.remove('spinning');
    refreshBtn.disabled = false;
}

function showError(msg) {
    errorMessage.textContent = msg;
    errorContainer.classList.remove('hidden');
}

function hideError() {
    errorContainer.classList.add('hidden');
}

function showEmptyState() {
    emptyState.classList.remove('hidden');
}

function hideEmptyState() {
    emptyState.classList.add('hidden');
}

// Helper to escape HTML characters in live mockup
function escapeHtml(text) {
    const map = {
        '&': '&amp;',
        '<': '&lt;',
        '>': '&gt;',
        '"': '&quot;',
        "'": '&#039;'
    };
    return text.replace(/[&<>"']/g, function(m) { return map[m]; });
}
