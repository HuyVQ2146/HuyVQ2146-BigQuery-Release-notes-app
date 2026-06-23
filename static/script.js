// State Management
let releaseNotes = [];
let activeFilter = 'all';
let searchQuery = '';
let currentTweetData = null;

// DOM Elements
const refreshBtn = document.getElementById('refresh-btn');
const searchInput = document.getElementById('search-input');
const clearSearchBtn = document.getElementById('clear-search');
const typeFilters = document.getElementById('type-filters');
const releaseNotesContainer = document.getElementById('release-notes-container');
const lastUpdatedTimeEl = document.getElementById('last-updated-time');
const totalUpdatesCountEl = document.getElementById('total-updates-count');

// State Containers
const loadingState = document.getElementById('loading-state');
const errorState = document.getElementById('error-state');
const errorMessageEl = document.getElementById('error-message');
const emptyState = document.getElementById('empty-state');
const retryBtn = document.getElementById('retry-btn');
const resetFiltersBtn = document.getElementById('reset-filters-btn');

// Modal Elements
const tweetModal = document.getElementById('tweet-modal');
const closeModalBtn = document.getElementById('close-modal-btn');
const cancelTweetBtn = document.getElementById('cancel-tweet-btn');
const sendTweetBtn = document.getElementById('send-tweet-btn');
const tweetTextarea = document.getElementById('tweet-textarea');
const tweetRefDate = document.getElementById('tweet-ref-date');
const tweetRefType = document.getElementById('tweet-ref-type');
const charCounter = document.getElementById('char-counter');
const progressCircle = document.querySelector('.progress-ring__circle');
const helperTags = document.querySelectorAll('.tag-btn');

// Toast Elements
const toast = document.getElementById('toast');
const toastMessage = document.getElementById('toast-message');
const toastIcon = document.getElementById('toast-icon');

// Initialize App
document.addEventListener('DOMContentLoaded', () => {
    // Initialize Lucide Icons
    lucide.createIcons();
    
    // Fetch initial notes
    fetchReleaseNotes();
    
    // Setup Event Listeners
    setupEventListeners();
    
    // Setup Progress Ring
    setupProgressRing();
});

// Event Listeners Configuration
function setupEventListeners() {
    // Refresh Button Click
    refreshBtn.addEventListener('click', () => {
        fetchReleaseNotes(true);
    });

    // Retry Button Click (Error State)
    retryBtn.addEventListener('click', () => {
        fetchReleaseNotes(true);
    });

    // Reset Filters Button Click (Empty State)
    resetFiltersBtn.addEventListener('click', () => {
        searchInput.value = '';
        searchQuery = '';
        clearSearchBtn.style.display = 'none';
        
        // Reset filter tags UI
        document.querySelectorAll('.filter-tag').forEach(tag => tag.classList.remove('active'));
        document.querySelector('.filter-tag[data-type="all"]').classList.add('active');
        activeFilter = 'all';
        
        filterAndRenderNotes();
    });

    // Search Input
    searchInput.addEventListener('input', (e) => {
        searchQuery = e.target.value.toLowerCase().trim();
        clearSearchBtn.style.display = searchQuery.length > 0 ? 'block' : 'none';
        filterAndRenderNotes();
    });

    // Clear Search Input
    clearSearchBtn.addEventListener('click', () => {
        searchInput.value = '';
        searchQuery = '';
        clearSearchBtn.style.display = 'none';
        searchInput.focus();
        filterAndRenderNotes();
    });

    // Filter Tag Clicks
    typeFilters.addEventListener('click', (e) => {
        const target = e.target.closest('.filter-tag');
        if (!target) return;
        
        // Remove active class from all tags
        document.querySelectorAll('.filter-tag').forEach(tag => tag.classList.remove('active'));
        
        // Add active class to clicked tag
        target.classList.add('active');
        activeFilter = target.dataset.type;
        
        filterAndRenderNotes();
    });

    // Close Modal Button
    closeModalBtn.addEventListener('click', hideTweetModal);
    cancelTweetBtn.addEventListener('click', hideTweetModal);

    // Click outside modal to close
    tweetModal.addEventListener('click', (e) => {
        if (e.target === tweetModal) {
            hideTweetModal();
        }
    });

    // Keyboard listener for Modal Close (ESC)
    document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape' && tweetModal.classList.contains('active')) {
            hideTweetModal();
        }
    });

    // Tweet Textarea Input (Update character count & meter)
    tweetTextarea.addEventListener('input', updateCharCountMeter);

    // Helper hashtag buttons in modal composer
    helperTags.forEach(btn => {
        btn.addEventListener('click', () => {
            const hashtag = btn.dataset.tag;
            const currentVal = tweetTextarea.value;
            
            // Append with correct spacing
            if (currentVal.trim() === '') {
                tweetTextarea.value = hashtag;
            } else if (currentVal.endsWith(' ') || currentVal.endsWith('\n')) {
                tweetTextarea.value = currentVal + hashtag;
            } else {
                tweetTextarea.value = currentVal + ' ' + hashtag;
            }
            
            tweetTextarea.focus();
            updateCharCountMeter();
        });
    });

    // Share/Send Tweet Button Click
    sendTweetBtn.addEventListener('click', triggerTweetShare);
}

// Fetch Release Notes from Python Flask API
async function fetchReleaseNotes(forceRefresh = false) {
    showState('loading');
    
    // Animate spin on refresh buttons
    const spinIcon = refreshBtn.querySelector('.icon-spin-target');
    if (spinIcon) spinIcon.classList.add('spinning');
    refreshBtn.disabled = true;

    try {
        const url = `/api/releases${forceRefresh ? '?refresh=true' : ''}`;
        const response = await fetch(url);
        
        if (!response.ok) {
            throw new Error(`HTTP error! status: ${response.status}`);
        }
        
        const resData = await response.json();
        
        if (resData.status === 'error') {
            throw new Error(resData.message);
        }
        
        releaseNotes = resData.data;
        
        // Update stats
        updateLastCheckedTime();
        updateTotalStats();
        
        if (resData.status === 'warning') {
            showToast(resData.message, 'warning');
        } else if (forceRefresh) {
            showToast('Release notes successfully refreshed!', 'success');
        }

        filterAndRenderNotes();
        
    } catch (error) {
        console.error('Failed to load release notes:', error);
        errorMessageEl.textContent = error.message || 'Could not reach the server. Please check your network and try again.';
        showState('error');
    } finally {
        // Stop spinning refresh icon
        if (spinIcon) spinIcon.classList.remove('spinning');
        refreshBtn.disabled = false;
    }
}

// Filter and Render release notes to dashboard UI
function filterAndRenderNotes() {
    let filteredCount = 0;
    let htmlContent = '';

    releaseNotes.forEach(group => {
        // Filter individual updates inside each date group
        const matchedUpdates = group.updates.filter(update => {
            const matchesType = activeFilter === 'all' || update.type.toLowerCase() === activeFilter;
            const matchesSearch = searchQuery === '' || 
                update.type.toLowerCase().includes(searchQuery) ||
                group.date.toLowerCase().includes(searchQuery) ||
                update.description_text.toLowerCase().includes(searchQuery);
                
            return matchesType && matchesSearch;
        });

        if (matchedUpdates.length > 0) {
            filteredCount += matchedUpdates.length;
            
            // Build entry date structure
            htmlContent += `
                <div class="date-group">
                    <div class="date-header">
                        <div class="date-bullet"></div>
                        <h2 class="date-title">${group.date}</h2>
                    </div>
                    <div class="updates-list">
            `;

            // Build individual update cards
            matchedUpdates.forEach(update => {
                const tagClass = getTagClass(update.type);
                const borderVar = getTagBorderVariable(update.type);
                
                htmlContent += `
                    <div class="update-card" style="--tag-color: ${borderVar}">
                        <div class="update-card-header">
                            <span class="tag ${tagClass}">${update.type}</span>
                        </div>
                        <div class="update-body">
                            ${update.description_html}
                        </div>
                        <div class="update-card-footer">
                            <a href="${group.link}" target="_blank" rel="noopener noreferrer" class="card-btn">
                                <i data-lucide="external-link"></i>
                                <span>Official Docs</span>
                            </a>
                            <button class="card-btn card-btn-tweet" onclick="openTweetComposer('${group.date}', '${update.type}', \`${escapeJSString(update.description_text)}\`, '${group.link}')">
                                <i data-lucide="twitter"></i>
                                <span>Tweet Update</span>
                            </button>
                        </div>
                    </div>
                `;
            });

            htmlContent += `
                    </div>
                </div>
            `;
        }
    });

    if (filteredCount === 0) {
        showState('empty');
    } else {
        releaseNotesContainer.innerHTML = htmlContent;
        // Re-initialize dynamic Lucide icons in the rendered template
        lucide.createIcons();
        showState('content');
    }
}

// Map entry types to CSS styling classes
function getTagClass(type) {
    const t = type.toLowerCase();
    if (t.includes('feature')) return 'tag-feature';
    if (t.includes('announcement')) return 'tag-announcement';
    if (t.includes('issue') || t.includes('bug') || t.includes('fix')) return 'tag-issue';
    if (t.includes('deprecation')) return 'tag-deprecation';
    return 'tag-general';
}

// Map entry types to specific CSS root variables for accent borders
function getTagBorderVariable(type) {
    const t = type.toLowerCase();
    if (t.includes('feature')) return 'var(--color-feature)';
    if (t.includes('announcement')) return 'var(--color-announcement)';
    if (t.includes('issue') || t.includes('bug') || t.includes('fix')) return 'var(--color-issue)';
    if (t.includes('deprecation')) return 'var(--color-deprecation)';
    return 'var(--color-general)';
}

// Helper to switch page states (loading, error, content, empty)
function showState(state) {
    loadingState.style.display = state === 'loading' ? 'flex' : 'none';
    errorState.style.display = state === 'error' ? 'flex' : 'none';
    emptyState.style.display = state === 'empty' ? 'flex' : 'none';
    releaseNotesContainer.style.display = state === 'content' ? 'flex' : 'none';
}

// Update Last Checked Time in UI header
function updateLastCheckedTime() {
    const now = new Date();
    const formatted = now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }) + 
                      ' ' + now.toLocaleDateString([], { month: 'short', day: 'numeric' });
    lastUpdatedTimeEl.textContent = formatted;
}

// Update stats count in UI header
function updateTotalStats() {
    let count = 0;
    releaseNotes.forEach(group => {
        count += group.updates.length;
    });
    totalUpdatesCountEl.textContent = count;
}

// Set up Progress ring circumference calculations
let ringCircumference = 0;
function setupProgressRing() {
    const radius = progressCircle.r.baseVal.value;
    ringCircumference = radius * 2 * Math.PI;
    progressCircle.style.strokeDasharray = `${ringCircumference} ${ringCircumference}`;
    progressCircle.style.strokeDashoffset = ringCircumference;
}

// Set progress ring offset based on percentage
function setProgressPercent(percent) {
    const clampedPercent = Math.min(Math.max(percent, 0), 100);
    const offset = ringCircumference - (clampedPercent / 100) * ringCircumference;
    progressCircle.style.strokeDashoffset = offset;
}

// Open custom Tweet modal and auto-compose contents
function openTweetComposer(date, type, plainTextDesc, link) {
    currentTweetData = { date, type, plainTextDesc, link };
    
    // Setup Modal Metadata Reference
    tweetRefDate.textContent = date;
    tweetRefType.textContent = type;
    tweetRefType.className = `ref-type-tag ${getTagClass(type)}`;
    
    // Auto-generate Tweet content
    // X handles URLs as 23 characters. Let's make sure our local truncation accounts for that correctly.
    // Standard format: "BigQuery [June 22, 2026] Feature: description... Docs: URL"
    const prefix = `BigQuery [${date}] ${type}: `;
    const suffix = `\n\nDocs: ${link}`;
    
    const maxDescLength = 280 - prefix.length - `\n\nDocs: `.length - 23; // 23 characters for Twitter URL wrap
    
    let description = plainTextDesc;
    if (description.length > maxDescLength) {
        description = description.slice(0, maxDescLength - 3) + '...';
    }
    
    const draftText = `${prefix}${description}${suffix}`;
    tweetTextarea.value = draftText;
    
    // Show Modal
    tweetModal.classList.add('active');
    
    // Focus composer & scroll to top of textarea
    setTimeout(() => {
        tweetTextarea.focus();
        tweetTextarea.setSelectionRange(draftText.length, draftText.length);
    }, 100);
    
    updateCharCountMeter();
}

function hideTweetModal() {
    tweetModal.classList.remove('active');
    currentTweetData = null;
}

// Calculate Twitter tweet length correctly (replacing HTTP links with 23-char replacements)
function calculateTwitterLength(text) {
    // Regex for matching URL strings
    const urlRegex = /https?:\/\/[^\s]+/g;
    let len = text.length;
    
    const urls = text.match(urlRegex) || [];
    urls.forEach(url => {
        // Deduct actual length and add standard 23 char penalty
        len = len - url.length + 23;
    });
    
    return len;
}

// Update Counter and Progress Ring on text change
function updateCharCountMeter() {
    const text = tweetTextarea.value;
    const count = calculateTwitterLength(text);
    
    // Update Text label
    charCounter.textContent = `${count} / 280`;
    
    // Progress percentage
    const percent = (count / 280) * 100;
    setProgressPercent(percent);
    
    // Color states of meter
    const meterContainer = document.querySelector('.char-count-container');
    const circle = progressCircle;
    
    meterContainer.classList.remove('warning', 'error');
    circle.style.stroke = '#1d9bf0'; // default X blue
    
    if (count > 280) {
        meterContainer.classList.add('error');
        circle.style.stroke = 'var(--color-issue)'; // red
        sendTweetBtn.disabled = true;
    } else if (count >= 250) {
        meterContainer.classList.add('warning');
        circle.style.stroke = 'var(--color-deprecation)'; // orange
        sendTweetBtn.disabled = false;
    } else {
        sendTweetBtn.disabled = false;
    }
    
    if (count === 0) {
        sendTweetBtn.disabled = true;
    }
}

// Send user to X Web Intent
function triggerTweetShare() {
    const tweetText = tweetTextarea.value.trim();
    if (!tweetText || calculateTwitterLength(tweetText) > 280) return;
    
    const intentUrl = `https://twitter.com/intent/tweet?text=${encodeURIComponent(tweetText)}`;
    
    // Open in popup or new tab
    window.open(intentUrl, '_blank', 'noopener,noreferrer,width=550,height=420');
    
    hideTweetModal();
    showToast('Opening share window on X (Twitter)!', 'success');
}

// Toast System
let toastTimeout;
function showToast(message, type = 'success') {
    clearTimeout(toastTimeout);
    
    toastMessage.textContent = message;
    
    // Set toast class types
    toast.className = `toast show ${type}`;
    
    // Set lucide icon
    let iconName = 'info';
    if (type === 'success') iconName = 'check-circle';
    if (type === 'error') iconName = 'alert-triangle';
    if (type === 'warning') iconName = 'alert-circle';
    
    toastIcon.setAttribute('data-lucide', iconName);
    lucide.createIcons(); // update toast icons
    
    // Auto hide
    toastTimeout = setTimeout(() => {
        toast.classList.remove('show');
    }, 4000);
}

// Escape backticks and double quotes for templating string inline in onclick
function escapeJSString(str) {
    if (!str) return '';
    return str
        .replace(/\\/g, '\\\\')
        .replace(/"/g, '\\"')
        .replace(/'/g, "\\'")
        .replace(/`/g, '\\`')
        .replace(/\n/g, '\\n')
        .replace(/\r/g, '\\r');
}
