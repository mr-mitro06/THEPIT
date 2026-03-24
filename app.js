// ============================================
// THE PIT v0.1 — Application Logic
// ============================================

// ===== SUPABASE CONFIG =====
// >>> REPLACE THESE WITH YOUR ACTUAL SUPABASE CREDENTIALS <<<
const SUPABASE_URL = 'YOUR_SUPABASE_URL';
const SUPABASE_ANON_KEY = 'YOUR_SUPABASE_ANON_KEY';
const ADMIN_EMAIL = 'abhinavdas2600@gmail.com';

let supabase = null;
try {
  if (window.supabase && SUPABASE_URL && !SUPABASE_URL.startsWith('YOUR_')) {
    supabase = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
  }
} catch(e) { console.error('Supabase init failed:', e); }

// ===== STATE =====
const State = {
  user: null,
  profile: null,
  listings: [],
  currentListing: null,
  reportTarget: { type: '', id: '' },
  selectedGender: '',
  avatarData: '',
};

// ===== BOOT SEQUENCE =====
const Boot = {
  lines: [
    '> INITIALIZING SYSTEM...',
    '> LOADING KERNEL MODULES.......... OK',
    '> ESTABLISHING SECURE CHANNEL..... OK',
    '> DECRYPTING NEURAL PATHWAYS...... OK',
    '> SCANNING FOR THREATS............ CLEAR',
    '> SYSTEM STATUS: ONLINE',
    '',
    '  ████████╗██╗  ██╗███████╗    ██████╗ ██╗████████╗',
    '  ╚══██╔══╝██║  ██║██╔════╝    ██╔══██╗██║╚══██╔══╝',
    '     ██║   ███████║█████╗      ██████╔╝██║   ██║   ',
    '     ██║   ██╔══██║██╔══╝      ██╔═══╝ ██║   ██║   ',
    '     ██║   ██║  ██║███████╗    ██║     ██║   ██║   ',
    '     ╚═╝   ╚═╝  ╚═╝╚══════╝    ╚═╝     ╚═╝   ╚═╝   ',
    '',
    '> ENTER THE PIT',
  ],
  async run() {
    const terminal = document.getElementById('boot-terminal');
    terminal.innerHTML = '';
    for (const text of this.lines) {
      const line = document.createElement('div');
      line.className = 'line';
      line.style.opacity = '0';
      terminal.appendChild(line);
      await this.typeLine(line, text);
      line.style.opacity = '1';
      await this.wait(80);
    }
    const cursor = document.createElement('span');
    cursor.className = 'cursor';
    terminal.lastChild.appendChild(cursor);
    await this.wait(1200);
    // Check for existing session
    await Auth.checkSession();
  },
  async typeLine(el, text) {
    for (let i = 0; i < text.length; i++) {
      el.textContent = text.substring(0, i + 1);
      el.style.opacity = '1';
      await this.wait(text.startsWith('  ') ? 5 : 18);
    }
  },
  wait(ms) { return new Promise(r => setTimeout(r, ms)); },
};

// ===== TOAST =====
const Toast = {
  show(msg, type = 'info', duration = 3000) {
    const container = document.getElementById('toast-container');
    const toast = document.createElement('div');
    toast.className = `toast ${type}`;
    toast.textContent = msg;
    container.appendChild(toast);
    setTimeout(() => {
      toast.style.animation = 'slideOut .3s ease forwards';
      setTimeout(() => toast.remove(), 300);
    }, duration);
  },
  success(msg) { this.show(msg, 'success'); },
  error(msg) { this.show(msg, 'error', 4000); },
  info(msg) { this.show(msg, 'info'); },
};

// ===== AUTH =====
const Auth = {
  isLogin: true,

  toggleForm() {
    this.isLogin = !this.isLogin;
    document.getElementById('auth-form-login').style.display = this.isLogin ? 'block' : 'none';
    document.getElementById('auth-form-signup').style.display = this.isLogin ? 'none' : 'block';
    const toggle = document.getElementById('auth-toggle');
    toggle.innerHTML = this.isLogin
      ? 'no account? <span onclick="Auth.toggleForm()">CREATE ONE</span>'
      : 'already have access? <span onclick="Auth.toggleForm()">LOGIN</span>';
    document.querySelector('.auth-title').textContent = this.isLogin ? 'ENTER THE PIT' : 'CREATE IDENTITY';
    document.querySelector('.auth-title').setAttribute('data-text', this.isLogin ? 'ENTER THE PIT' : 'CREATE IDENTITY');
  },

  async login() {
    const email = document.getElementById('login-email').value.trim();
    const password = document.getElementById('login-password').value;
    const errEl = document.getElementById('login-error');
    errEl.style.display = 'none';
    if (!email || !password) { errEl.textContent = 'ALL FIELDS REQUIRED'; errEl.style.display = 'block'; return; }
    try {
      const { data, error } = await supabase.auth.signInWithPassword({ email, password });
      if (error) throw error;
      State.user = data.user;
      await this.loadProfile();
    } catch (e) {
      errEl.textContent = e.message || 'ACCESS DENIED';
      errEl.style.display = 'block';
    }
  },

  async signup() {
    const username = document.getElementById('signup-username').value.trim();
    const email = document.getElementById('signup-email').value.trim();
    const password = document.getElementById('signup-password').value;
    const errEl = document.getElementById('signup-error');
    errEl.style.display = 'none';
    if (!username || !email || !password) { errEl.textContent = 'ALL FIELDS REQUIRED'; errEl.style.display = 'block'; return; }
    if (password.length < 6) { errEl.textContent = 'PASSWORD TOO WEAK. MIN 6 CHARS.'; errEl.style.display = 'block'; return; }
    try {
      const { data, error } = await supabase.auth.signUp({ email, password });
      if (error) throw error;
      State.user = data.user;
      // Create profile
      const { error: profileErr } = await supabase.from('profiles').insert({
        id: data.user.id,
        username,
        email,
        balance: 0,
        is_admin: email === ADMIN_EMAIL,
      });
      if (profileErr) throw profileErr;
      UI.showScreen('profile-setup');
      Toast.success('IDENTITY CREATED. COMPLETE YOUR PROFILE.');
    } catch (e) {
      errEl.textContent = e.message || 'REGISTRATION FAILED';
      errEl.style.display = 'block';
    }
  },

  async checkSession() {
    try {
      if (!supabase) throw new Error('Supabase not initialized');
      const { data: { session } } = await supabase.auth.getSession();
      if (session) {
        State.user = session.user;
        await this.loadProfile();
      } else {
        UI.showScreen('auth-screen');
      }
    } catch (e) {
      console.warn(e.message);
      UI.showScreen('auth-screen');
    }
  },

  async loadProfile() {
    try {
      const { data, error } = await supabase.from('profiles').select('*').eq('id', State.user.id).single();
      if (error) throw error;
      State.profile = data;
      if (!data.nickname && !data.bio) {
        UI.showScreen('profile-setup');
      } else {
        App.boot();
      }
    } catch (e) {
      Toast.error('FAILED TO LOAD PROFILE: ' + e.message);
      UI.showScreen('auth-screen');
    }
  },

  async logout() {
    await supabase.auth.signOut();
    State.user = null;
    State.profile = null;
    State.listings = [];
    UI.closeDropdown();
    document.getElementById('main-app').classList.remove('active');
    UI.showScreen('auth-screen');
    Toast.info('DISCONNECTED FROM THE PIT');
  },
};

// ===== PROFILE =====
const Profile = {
  handleAvatar(e) {
    const file = e.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => {
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement('canvas');
        const MAX = 200;
        let w = img.width, h = img.height;
        if (w > h) { h = (h / w) * MAX; w = MAX; } else { w = (w / h) * MAX; h = MAX; }
        canvas.width = w; canvas.height = h;
        canvas.getContext('2d').drawImage(img, 0, 0, w, h);
        State.avatarData = canvas.toDataURL('image/jpeg', 0.6);
        const upload = document.getElementById('avatar-upload');
        upload.innerHTML = `<img src="${State.avatarData}" alt="avatar">`;
      };
      img.src = ev.target.result;
    };
    reader.readAsDataURL(file);
  },

  setGender(btn, gender) {
    document.querySelectorAll('.gender-btn').forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
    State.selectedGender = gender;
  },

  async complete() {
    const nickname = document.getElementById('setup-nickname').value.trim();
    const bio = document.getElementById('setup-bio').value.trim();
    if (!nickname) { Toast.error('NICKNAME REQUIRED'); return; }
    try {
      const { error } = await supabase.from('profiles').update({
        nickname,
        bio,
        gender: State.selectedGender,
        avatar_url: State.avatarData,
      }).eq('id', State.user.id);
      if (error) throw error;
      State.profile = { ...State.profile, nickname, bio, gender: State.selectedGender, avatar_url: State.avatarData };
      Toast.success('PROFILE CONFIGURED. WELCOME TO THE PIT.');
      App.boot();
    } catch (e) {
      Toast.error('PROFILE UPDATE FAILED: ' + e.message);
    }
  },
};

// ===== MAIN APP =====
const App = {
  boot() {
    document.querySelectorAll('.screen').forEach(s => s.classList.remove('active'));
    const main = document.getElementById('main-app');
    main.classList.add('active');
    // Update header
    document.getElementById('user-name-display').textContent = State.profile.nickname || State.profile.username;
    document.getElementById('user-balance').textContent = '$' + parseFloat(State.profile.balance || 0).toFixed(2);
    if (State.profile.avatar_url) {
      const av = document.getElementById('user-avatar-small');
      av.src = State.profile.avatar_url;
      av.style.display = 'block';
    }
    // Show admin tab
    if (State.profile.is_admin) {
      document.getElementById('admin-tab').style.display = 'block';
    }
    Listings.loadAll();
    Realtime.subscribe();
  },
};

// ===== UI =====
const UI = {
  showScreen(id) {
    document.querySelectorAll('.screen').forEach(s => s.classList.remove('active'));
    document.getElementById(id).classList.add('active');
    document.getElementById('main-app').classList.remove('active');
  },

  switchTab(tab) {
    document.querySelectorAll('.nav-tab').forEach(t => t.classList.remove('active'));
    document.querySelector(`[data-tab="${tab}"]`).classList.add('active');
    ['marketplace', 'my-listings', 'admin'].forEach(t => {
      const el = document.getElementById('tab-' + t);
      if (el) el.style.display = t === tab ? 'block' : 'none';
    });
    if (tab === 'my-listings') Listings.loadMine();
    if (tab === 'admin' && State.profile.is_admin) Admin.load();
  },

  openCreateModal() { document.getElementById('create-modal').classList.add('active'); },

  closeModal(id) {
    document.getElementById(id).classList.remove('active');
    State.currentListing = null;
  },

  openDetailModal(listing) {
    State.currentListing = listing;
    document.getElementById('detail-title').textContent = listing.title;
    document.getElementById('detail-desc').textContent = listing.description || 'no description provided.';
    const img = document.getElementById('detail-img');
    img.src = listing.image_url || '';
    img.style.display = listing.image_url ? 'block' : 'none';
    document.getElementById('detail-current-bid').textContent = '$' + parseFloat(listing.current_bid || 0).toFixed(2);
    document.getElementById('detail-bidder').textContent = listing.highest_bidder_name || '—';
    document.getElementById('detail-owner').textContent = listing.owner_name || '—';
    document.getElementById('detail-status').textContent = listing.is_active ? 'ACTIVE' : 'CLOSED';
    document.getElementById('detail-status').style.color = listing.is_active ? 'var(--green)' : 'var(--red)';
    // Hide bid form if own listing or closed
    const bidForm = document.getElementById('bid-form');
    bidForm.style.display = (listing.owner_id === State.user.id || !listing.is_active) ? 'none' : 'flex';
    document.getElementById('bid-amount').value = '';
    document.getElementById('detail-modal').classList.add('active');
    Comments.load(listing.id);
  },

  toggleDropdown() {
    document.getElementById('user-dropdown').classList.toggle('open');
  },

  closeDropdown() {
    document.getElementById('user-dropdown').classList.remove('open');
  },

  showProfile() {
    this.closeDropdown();
    const p = State.profile;
    document.getElementById('profile-content').innerHTML = `
      <div style="text-align:center;margin-bottom:16px">
        ${p.avatar_url ? `<img src="${p.avatar_url}" style="width:80px;height:80px;object-fit:cover;border:1px solid var(--border);margin-bottom:8px">` : ''}
        <div style="font-size:16px;font-weight:700;color:var(--green)">${p.nickname || p.username}</div>
        <div style="font-size:11px;color:var(--text-muted)">@${p.username}</div>
      </div>
      <div style="border:1px solid var(--border);padding:12px;margin-bottom:8px">
        <div style="font-size:10px;color:var(--text-dim);text-transform:uppercase">BIO</div>
        <div style="font-size:12px;margin-top:4px">${p.bio || 'no bio set.'}</div>
      </div>
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px">
        <div style="border:1px solid var(--border);padding:12px;text-align:center">
          <div style="font-size:10px;color:var(--text-dim);text-transform:uppercase">BALANCE</div>
          <div style="font-size:16px;font-weight:700;color:var(--yellow)">$${parseFloat(p.balance || 0).toFixed(2)}</div>
        </div>
        <div style="border:1px solid var(--border);padding:12px;text-align:center">
          <div style="font-size:10px;color:var(--text-dim);text-transform:uppercase">GENDER</div>
          <div style="font-size:14px;margin-top:2px">${p.gender || '—'}</div>
        </div>
      </div>
    `;
    document.getElementById('profile-modal').classList.add('active');
  },

  openReportModal(type) {
    State.reportTarget = { type, id: State.currentListing?.id || '' };
    document.getElementById('report-reason').value = '';
    document.getElementById('report-modal').classList.add('active');
  },

  renderCard(listing) {
    return `
      <div class="card" onclick="UI.openDetailModal(State.listings.find(l=>l.id==='${listing.id}'))">
        ${listing.image_url ? `<img class="card-img" src="${listing.image_url}" alt="${listing.title}">` : `<div class="card-img" style="display:flex;align-items:center;justify-content:center;color:var(--text-dim);font-size:24px">⌁</div>`}
        <div class="card-body">
          <div class="card-title">${listing.title}</div>
          <div class="card-meta">by ${listing.owner_name || 'unknown'}</div>
          <div class="card-bid">
            <div><div class="card-bid-label">CURRENT BID</div><div class="card-bid-amount">$${parseFloat(listing.current_bid || 0).toFixed(2)}</div></div>
          </div>
        </div>
        <div class="card-status ${listing.is_active ? 'active' : 'closed'}">${listing.is_active ? 'LIVE' : 'CLOSED'}</div>
      </div>
    `;
  },
};

// Close dropdown on outside click
document.addEventListener('click', (e) => {
  if (!e.target.closest('.dropdown')) UI.closeDropdown();
});

// ===== LISTINGS =====
const Listings = {
  imageData: '',

  previewImage(e) {
    const file = e.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => {
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement('canvas');
        const MAX = 350;
        let w = img.width, h = img.height;
        if (w > h) { h = (h / w) * MAX; w = MAX; } else { w = (w / h) * MAX; h = MAX; }
        canvas.width = w; canvas.height = h;
        canvas.getContext('2d').drawImage(img, 0, 0, w, h);
        this.imageData = canvas.toDataURL('image/jpeg', 0.3);
        const preview = document.getElementById('create-image-preview');
        preview.src = this.imageData;
        preview.style.display = 'block';
      };
      img.src = ev.target.result;
    };
    reader.readAsDataURL(file);
  },

  async create() {
    const title = document.getElementById('create-title').value.trim();
    const desc = document.getElementById('create-desc').value.trim();
    const startBid = parseFloat(document.getElementById('create-start-bid').value) || 0;
    if (!title) { Toast.error('TITLE REQUIRED'); return; }
    try {
      const { error } = await supabase.from('listings').insert({
        owner_id: State.user.id,
        title,
        description: desc,
        image_url: this.imageData,
        current_bid: startBid,
      });
      if (error) throw error;
      Toast.success('ITEM DROPPED INTO THE PIT');
      UI.closeModal('create-modal');
      // Reset form
      document.getElementById('create-title').value = '';
      document.getElementById('create-desc').value = '';
      document.getElementById('create-start-bid').value = '';
      document.getElementById('create-image').value = '';
      document.getElementById('create-image-preview').style.display = 'none';
      this.imageData = '';
      await this.loadAll();
    } catch (e) {
      Toast.error('LISTING FAILED: ' + e.message);
    }
  },

  async loadAll() {
    document.getElementById('listings-loader').style.display = 'block';
    try {
      const { data, error } = await supabase
        .from('listings')
        .select('*, owner:profiles!owner_id(username, nickname), bidder:profiles!highest_bidder_id(username, nickname)')
        .order('created_at', { ascending: false });
      if (error) throw error;
      State.listings = (data || []).map(l => ({
        ...l,
        owner_name: l.owner?.nickname || l.owner?.username || 'unknown',
        highest_bidder_name: l.bidder?.nickname || l.bidder?.username || null,
      }));
      this.renderGrid('listings-grid', State.listings);
      document.getElementById('empty-state').style.display = State.listings.length ? 'none' : 'block';
    } catch (e) {
      Toast.error('FAILED TO LOAD LISTINGS: ' + e.message);
    }
    document.getElementById('listings-loader').style.display = 'none';
  },

  async loadMine() {
    const mine = State.listings.filter(l => l.owner_id === State.user.id);
    this.renderGrid('my-listings-grid', mine);
  },

  renderGrid(gridId, items) {
    const grid = document.getElementById(gridId);
    if (!items.length) {
      grid.innerHTML = '<div class="empty-state"><div class="icon">⌁</div>nothing here. the pit is empty.</div>';
      return;
    }
    grid.innerHTML = items.map(l => UI.renderCard(l)).join('');
  },
};

// ===== BIDS =====
const Bids = {
  async place() {
    const amount = parseFloat(document.getElementById('bid-amount').value);
    const listing = State.currentListing;
    if (!listing) return;
    if (!amount || amount <= 0) { Toast.error('INVALID BID AMOUNT'); return; }
    if (amount <= parseFloat(listing.current_bid || 0)) {
      Toast.error('LOW BID REJECTED. BID MUST EXCEED $' + parseFloat(listing.current_bid).toFixed(2));
      return;
    }
    if (amount > parseFloat(State.profile.balance || 0)) {
      Toast.error('INSUFFICIENT BALANCE. SKILL ISSUE DETECTED.');
      return;
    }
    try {
      const { error } = await supabase.rpc('place_bid', {
        p_listing_id: listing.id,
        p_amount: amount,
      });
      if (error) throw error;
      Toast.success('BID PLACED. YOU\'RE IN THE PIT NOW.');
      // Update local balance
      State.profile.balance = parseFloat(State.profile.balance) - amount;
      document.getElementById('user-balance').textContent = '$' + parseFloat(State.profile.balance).toFixed(2);
      // Refresh
      await Listings.loadAll();
      // Update detail modal if still open
      const updated = State.listings.find(l => l.id === listing.id);
      if (updated) UI.openDetailModal(updated);
    } catch (e) {
      Toast.error(e.message || 'BID FAILED');
    }
  },
};

// ===== COMMENTS =====
const Comments = {
  currentListingId: null,

  async load(listingId) {
    this.currentListingId = listingId;
    const container = document.getElementById('comments-list');
    container.innerHTML = '<div style="color:var(--text-dim);font-size:11px">loading transmissions...</div>';
    try {
      const { data, error } = await supabase
        .from('comments')
        .select('*, user:profiles!user_id(username, nickname)')
        .eq('listing_id', listingId)
        .order('created_at', { ascending: true });
      if (error) throw error;
      if (!data || !data.length) {
        container.innerHTML = '<div style="color:var(--text-dim);font-size:11px">no transmissions yet. be the first.</div>';
        return;
      }
      container.innerHTML = data.map(c => `
        <div class="comment">
          <div class="comment-header">
            <span class="comment-user">${c.user?.nickname || c.user?.username || 'anon'}</span>
            <span class="comment-time">${new Date(c.created_at).toLocaleString()}</span>
          </div>
          <div class="comment-text">${this.escapeHtml(c.content)}</div>
          ${c.user_id === State.user.id ? `<button class="btn btn-sm" style="margin-top:4px;font-size:10px" onclick="Comments.edit('${c.id}','${this.escapeAttr(c.content)}')">EDIT</button>` : ''}
        </div>
      `).join('');
    } catch (e) {
      container.innerHTML = '<div style="color:var(--red);font-size:11px">failed to load transmissions.</div>';
    }
  },

  async add() {
    const input = document.getElementById('comment-input');
    const content = input.value.trim();
    if (!content) return;
    if (!this.currentListingId) return;
    try {
      const { error } = await supabase.from('comments').insert({
        listing_id: this.currentListingId,
        user_id: State.user.id,
        content,
      });
      if (error) throw error;
      input.value = '';
      Toast.success('TRANSMISSION SENT');
      await this.load(this.currentListingId);
    } catch (e) {
      Toast.error('TRANSMISSION FAILED: ' + e.message);
    }
  },

  async edit(commentId, oldContent) {
    const newContent = prompt('EDIT TRANSMISSION:', oldContent);
    if (!newContent || newContent === oldContent) return;
    try {
      const { error } = await supabase.from('comments').update({
        content: newContent,
        updated_at: new Date().toISOString(),
      }).eq('id', commentId);
      if (error) throw error;
      Toast.success('TRANSMISSION UPDATED');
      await this.load(this.currentListingId);
    } catch (e) {
      Toast.error('EDIT FAILED: ' + e.message);
    }
  },

  escapeHtml(str) {
    const d = document.createElement('div');
    d.textContent = str;
    return d.innerHTML;
  },

  escapeAttr(str) {
    return str.replace(/'/g, "\\'").replace(/"/g, '&quot;');
  },
};

// ===== REPORTS =====
const Reports = {
  async submit() {
    const reason = document.getElementById('report-reason').value.trim();
    if (!reason) { Toast.error('REASON REQUIRED'); return; }
    try {
      const { error } = await supabase.from('reports').insert({
        reporter_id: State.user.id,
        target_type: State.reportTarget.type,
        target_id: State.reportTarget.id,
        reason,
      });
      if (error) throw error;
      Toast.success('REPORT SUBMITTED TO ADMIN');
      UI.closeModal('report-modal');
    } catch (e) {
      Toast.error('REPORT FAILED: ' + e.message);
    }
  },
};

// ===== ADMIN =====
const Admin = {
  async load() {
    if (!State.profile.is_admin) return;
    const content = document.getElementById('admin-content');
    content.innerHTML = '<div class="loading-bar"></div>';
    try {
      const [usersRes, reportsRes] = await Promise.all([
        supabase.from('profiles').select('*').order('created_at', { ascending: false }),
        supabase.from('reports').select('*, reporter:profiles!reporter_id(username)').order('created_at', { ascending: false }),
      ]);
      const users = usersRes.data || [];
      const reports = reportsRes.data || [];

      content.innerHTML = `
        <div class="admin-card">
          <h3>⚡ USER MANAGEMENT (${users.length})</h3>
          ${users.map(u => `
            <div class="user-row">
              <div>
                <span class="username">${u.nickname || u.username}</span>
                <span class="email" style="margin-left:8px">@${u.username} · ${u.email}</span>
              </div>
              <div style="display:flex;gap:6px;align-items:center">
                <span style="color:var(--yellow);font-size:11px">$${parseFloat(u.balance||0).toFixed(2)}</span>
                <button class="btn btn-sm" onclick="Admin.addBalance('${u.id}')">+$</button>
                <button class="btn btn-sm btn-red" onclick="Admin.toggleBan('${u.id}',${!u.is_banned})">${u.is_banned ? 'UNBAN' : 'BAN'}</button>
              </div>
            </div>
          `).join('')}
        </div>
        <div class="admin-card">
          <h3>⚑ REPORTS (${reports.length})</h3>
          ${reports.length ? reports.map(r => `
            <div class="report-row">
              <div style="display:flex;justify-content:space-between;margin-bottom:4px">
                <span style="font-size:11px;color:var(--text-muted)">from: ${r.reporter?.username || 'unknown'} · ${r.target_type}</span>
                <span class="report-status ${r.status}">${r.status}</span>
              </div>
              <div style="font-size:12px;margin-bottom:6px">${r.reason}</div>
              ${r.status === 'pending' ? `<button class="btn btn-sm btn-green" onclick="Admin.resolveReport('${r.id}')">RESOLVE</button>` : ''}
            </div>
          `).join('') : '<div style="color:var(--text-dim);font-size:12px">no reports. the pit is clean.</div>'}
        </div>
        <div class="admin-card">
          <h3>🔒 MANAGE LISTINGS</h3>
          ${State.listings.map(l => `
            <div class="user-row">
              <span style="color:var(--text-primary)">${l.title}</span>
              <div style="display:flex;gap:6px">
                <button class="btn btn-sm btn-yellow" onclick="Admin.toggleListing('${l.id}',${!l.is_active})">${l.is_active ? 'CLOSE' : 'REOPEN'}</button>
                <button class="btn btn-sm btn-red" onclick="Admin.deleteListing('${l.id}')">DELETE</button>
              </div>
            </div>
          `).join('')}
        </div>
      `;
    } catch (e) {
      content.innerHTML = `<div style="color:var(--red)">ADMIN LOAD FAILED: ${e.message}</div>`;
    }
  },

  async addBalance(userId) {
    const amountStr = prompt('ENTER AMOUNT TO ADD:');
    const amount = parseFloat(amountStr);
    if (!amount || amount <= 0) { Toast.error('INVALID AMOUNT'); return; }
    try {
      const { error } = await supabase.rpc('admin_add_balance', { target_user_id: userId, amount });
      if (error) throw error;
      Toast.success('BALANCE UPDATED');
      this.load();
      // Update own balance display if it's the current user
      if (userId === State.user.id) {
        State.profile.balance = parseFloat(State.profile.balance) + amount;
        document.getElementById('user-balance').textContent = '$' + parseFloat(State.profile.balance).toFixed(2);
      }
    } catch (e) { Toast.error('FAILED: ' + e.message); }
  },

  async toggleBan(userId, ban) {
    if (!confirm(ban ? 'BAN THIS USER?' : 'UNBAN THIS USER?')) return;
    try {
      const { error } = await supabase.rpc('admin_toggle_ban', { target_user_id: userId, ban_status: ban });
      if (error) throw error;
      Toast.success(ban ? 'USER BANNED' : 'USER UNBANNED');
      this.load();
    } catch (e) { Toast.error('FAILED: ' + e.message); }
  },

  async resolveReport(reportId) {
    try {
      const { error } = await supabase.from('reports').update({ status: 'resolved' }).eq('id', reportId);
      if (error) throw error;
      Toast.success('REPORT RESOLVED');
      this.load();
    } catch (e) { Toast.error('FAILED: ' + e.message); }
  },

  async toggleListing(listingId, active) {
    try {
      const { error } = await supabase.from('listings').update({ is_active: active }).eq('id', listingId);
      if (error) throw error;
      Toast.success(active ? 'LISTING REOPENED' : 'LISTING CLOSED');
      await Listings.loadAll();
      this.load();
    } catch (e) { Toast.error('FAILED: ' + e.message); }
  },

  async deleteListing(listingId) {
    if (!confirm('DELETE THIS LISTING? THIS CANNOT BE UNDONE.')) return;
    try {
      const { error } = await supabase.from('listings').delete().eq('id', listingId);
      if (error) throw error;
      Toast.success('LISTING DELETED');
      await Listings.loadAll();
      this.load();
    } catch (e) { Toast.error('FAILED: ' + e.message); }
  },
};

// ===== REALTIME =====
const Realtime = {
  channel: null,
  subscribe() {
    if (this.channel) supabase.removeChannel(this.channel);
    this.channel = supabase
      .channel('pit-realtime')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'listings' }, () => {
        Listings.loadAll();
      })
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'bids' }, (payload) => {
        const bid = payload.new;
        if (bid.bidder_id !== State.user.id) {
          Toast.info('NEW BID DETECTED: $' + parseFloat(bid.amount).toFixed(2));
        }
        Listings.loadAll();
        // Refresh detail modal if viewing the same listing
        if (State.currentListing && State.currentListing.id === bid.listing_id) {
          setTimeout(() => {
            const updated = State.listings.find(l => l.id === bid.listing_id);
            if (updated) UI.openDetailModal(updated);
          }, 500);
        }
      })
      .subscribe();
  },
};

// ===== SERVICE WORKER =====
if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('sw.js').catch(() => {});
}

// ===== INIT =====
if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', () => Boot.run());
} else {
  Boot.run();
}
