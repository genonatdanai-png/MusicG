window.SocialApp = (() => {
  const viewTabs = document.querySelectorAll('.view-tab');
  const viewSections = {
    library: document.getElementById('viewLibrary'),
    playlists: document.getElementById('viewPlaylists'),
    explore: document.getElementById('viewExplore'),
    group: document.getElementById('viewGroup'),
  };

  const createPlaylistForm = document.getElementById('createPlaylistForm');
  const newPlaylistName = document.getElementById('newPlaylistName');
  const newPlaylistPublic = document.getElementById('newPlaylistPublic');
  const myPlaylistsGrid = document.getElementById('myPlaylistsGrid');
  const activePlaylistDetail = document.getElementById('activePlaylistDetail');
  const backupListBtn = document.getElementById('backupListBtn');
  const restoreListInput = document.getElementById('restoreListInput');

  const addToPlaylistModal = document.getElementById('addToPlaylistModal');
  const addToPlaylistBody = document.getElementById('addToPlaylistBody');
  const closeAddToPlBtn = document.getElementById('closeAddToPlBtn');

  const openCodeForm = document.getElementById('openCodeForm');
  const shareCodeInput = document.getElementById('shareCodeInput');
  const sharedTrackPreview = document.getElementById('sharedTrackPreview');
  const publicPlaylistsGrid = document.getElementById('publicPlaylistsGrid');
  const publicPlaylistDetail = document.getElementById('publicPlaylistDetail');

  const roomLiveDot = document.getElementById('roomLiveDot');
  const roomLobby = document.getElementById('roomLobby');
  const createRoomForm = document.getElementById('createRoomForm');
  const newRoomNameInput = document.getElementById('newRoomNameInput');
  const joinRoomForm = document.getElementById('joinRoomForm');
  const joinRoomCodeInput = document.getElementById('joinRoomCodeInput');
  const activeRoomPanel = document.getElementById('activeRoomPanel');
  const roomTitleText = document.getElementById('roomTitleText');
  const roomCodeText = document.getElementById('roomCodeText');
  const roomMemberCount = document.getElementById('roomMemberCount');
  const copyRoomLinkBtn = document.getElementById('copyRoomLinkBtn');
  const leaveRoomBtn = document.getElementById('leaveRoomBtn');
  const roomAddTrackSelect = document.getElementById('roomAddTrackSelect');
  const roomAddTrackBtn = document.getElementById('roomAddTrackBtn');
  const roomQueueList = document.getElementById('roomQueueList');
  const roomMembersList = document.getElementById('roomMembersList');
  const roomChatBox = document.getElementById('roomChatBox');
  const roomChatForm = document.getElementById('roomChatForm');
  const roomChatInput = document.getElementById('roomChatInput');

  let myPlaylists = [];
  let publicPlaylists = [];
  let selectedMyPlaylistId = null;
  let selectedPublicPlaylist = null;
  let pendingTrackForPlaylist = null;

  let activeRoom = null;
  let roomEventSource = null;
  let lastSyncedTrackKey = '';

  function switchView(name) {
    for (const tab of viewTabs) {
      tab.classList.toggle('active', tab.dataset.view === name);
    }
    for (const [k, el] of Object.entries(viewSections)) {
      if (el) el.classList.toggle('hidden', k !== name);
    }
    if (name === 'playlists') fetchMyPlaylists();
    if (name === 'explore') fetchPublicPlaylists();
    if (name === 'group') populateRoomTrackSelect();
  }

  for (const tab of viewTabs) {
    tab.addEventListener('click', () => switchView(tab.dataset.view));
  }

  async function copyText(text, okMsg = 'คัดลอกลิงก์แล้ว!') {
    try {
      await navigator.clipboard.writeText(text);
      showBanner(okMsg, 'success', 3000);
    } catch {
      showBanner(`คัดลอก: ${text}`, 'info', 5000);
    }
  }

  // --- Auto-Backup & Restore (Never lose your list!) ---
  function saveLocalBackup() {
    if (!currentUser?.id) return;
    const payload = {
      userId: currentUser.id,
      username: currentUser.username,
      tracks,
      playlists: myPlaylists,
      savedAt: new Date().toISOString(),
    };
    try {
      const json = JSON.stringify(payload);
      localStorage.setItem(`ytmp3_backup_${currentUser.id}`, json);
      if (currentUser.username) {
        localStorage.setItem(`ytmp3_backup_user_${currentUser.username}`, json);
      }
    } catch {}
  }

  async function tryAutoRestoreFromLocal() {
    if (!currentUser?.id || !navigator.onLine) return;
    if (tracks.length > 0 || myPlaylists.length > 0) return;
    const raw =
      localStorage.getItem(`ytmp3_backup_${currentUser.id}`) ||
      (currentUser.username ? localStorage.getItem(`ytmp3_backup_user_${currentUser.username}`) : null);
    if (!raw) return;
    try {
      const backup = JSON.parse(raw);
      if ((backup.tracks?.length || 0) === 0 && (backup.playlists?.length || 0) === 0) return;
      const res = await fetch('/api/sync/restore', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ tracks: backup.tracks || [], playlists: backup.playlists || [] }),
      });
      if (res.ok) {
        await fetchTracks();
        await fetchMyPlaylists();
        showBanner('กู้คืนลิสต์เพลงของคุณจากข้อมูลสำรองอัตโนมัติเรียบร้อย!', 'success', 4000);
      }
    } catch {}
  }

  backupListBtn?.addEventListener('click', () => {
    const data = {
      exportedAt: new Date().toISOString(),
      username: currentUser?.username || '',
      tracks,
      playlists: myPlaylists,
    };
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `yt-mp3-list-${currentUser?.username || 'backup'}.json`;
    a.click();
    URL.revokeObjectURL(url);
    showBanner('ดาวน์โหลดไฟล์สำรองลิสต์เพลงแล้ว', 'success', 3000);
  });

  restoreListInput?.addEventListener('change', async () => {
    const file = restoreListInput.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      const res = await fetch('/api/sync/restore', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          tracks: parsed.tracks || [],
          playlists: parsed.playlists || [],
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'กู้คืนไม่สำเร็จ');
      await fetchTracks();
      await fetchMyPlaylists();
      showBanner(`กู้คืนสำเร็จ: เพิ่มเพลง ${data.addedTracks} เพลง และลิสต์ ${data.addedPlaylists} ลิสต์`, 'success', 4500);
    } catch (err) {
      showBanner(err.message || 'ไฟล์สำรองไม่ถูกต้อง', 'error', 4000);
    } finally {
      restoreListInput.value = '';
    }
  });

  // --- Playlists ---
  async function fetchMyPlaylists() {
    if (!currentUser) return;
    try {
      const res = await fetch('/api/playlists');
      if (res.ok) {
        const data = await res.json();
        myPlaylists = Array.isArray(data.playlists) ? data.playlists : [];
        saveLocalBackup();
      }
    } catch {}
    renderMyPlaylists();
  }

  function renderMyPlaylists() {
    if (myPlaylists.length === 0) {
      myPlaylistsGrid.innerHTML = '<div class="empty-state"><p>ยังไม่มีลิสต์เพลง สร้างลิสต์แรกด้านบนได้เลย</p></div>';
      activePlaylistDetail.classList.add('hidden');
      return;
    }

    myPlaylistsGrid.innerHTML = myPlaylists
      .map(
        (pl) => `
      <div class="playlist-card">
        <div class="playlist-card-head">
          <h3>${escapeHtml(pl.name)}</h3>
          <span class="pill ${pl.isPublic ? 'online' : 'neutral'}">${pl.isPublic ? 'สาธารณะ' : 'ส่วนตัว'}</span>
        </div>
        <div class="playlist-card-meta">${pl.trackCount || 0} เพลง • รหัส: <strong>${escapeHtml(pl.shareCode)}</strong></div>
        <div class="playlist-card-actions">
          <button type="button" class="btn-primary" data-open-my-pl="${escapeHtml(pl.id)}">เปิดฟัง</button>
          <button type="button" class="btn-secondary" data-share-pl="${escapeHtml(pl.shareCode)}">แชร์ลิสต์</button>
          <button type="button" class="btn-secondary" data-room-pl="${escapeHtml(pl.id)}">ฟังเป็นกลุ่ม</button>
          <button type="button" class="btn-ghost" data-toggle-pub="${escapeHtml(pl.id)}">${pl.isPublic ? 'ตั้งส่วนตัว' : 'เปิดสาธารณะ'}</button>
          <button type="button" class="btn-ghost" data-del-pl="${escapeHtml(pl.id)}">ลบ</button>
        </div>
      </div>
    `
      )
      .join('');

    if (selectedMyPlaylistId) {
      const pl = myPlaylists.find((p) => p.id === selectedMyPlaylistId);
      if (pl) renderPlaylistDetail(pl, activePlaylistDetail, true);
      else activePlaylistDetail.classList.add('hidden');
    }
  }

  function renderPlaylistDetail(pl, container, isOwner) {
    container.classList.remove('hidden');
    const items = pl.tracks || [];
    container.innerHTML = `
      <div class="section-header" style="margin-bottom:12px;">
        <div>
          <h3>${escapeHtml(pl.name)}</h3>
          <p class="subtext">โดย ${escapeHtml(pl.ownerDisplayName)} (@${escapeHtml(pl.ownerUsername)}) • รหัส ${escapeHtml(pl.shareCode)} • ${items.length} เพลง</p>
        </div>
        <div class="library-tools">
          ${items.length > 0 ? `<button type="button" class="btn-primary" data-play-first-pl="1">เล่นทั้งลิสต์</button>` : ''}
          ${!isOwner ? `<button type="button" class="btn-secondary" data-clone-pl="${escapeHtml(pl.id)}">คัดลอกเข้าบัญชีฉัน</button>` : ''}
          <button type="button" class="btn-secondary" data-start-room-from-detail="1">เปิดห้องฟังเป็นกลุ่ม</button>
        </div>
      </div>
      ${
        items.length === 0
          ? '<p class="subtext">ยังไม่มีเพลงในลิสต์นี้ กดปุ่ม + ที่เพลงในแท็บ "คลังเพลงของฉัน" เพื่อเพิ่มเพลง</p>'
          : `<div class="track-list">${items
              .map(
                (t, idx) => `
              <div class="track-row" data-pl-play-idx="${idx}">
                <div class="track-index">${idx + 1}</div>
                <div class="track-thumb">${t.thumbnail ? `<img src="${escapeHtml(t.thumbnail)}" alt="" />` : '<span>♪</span>'}</div>
                <div class="track-info">
                  <div class="track-title-row">
                    <div class="track-title">${escapeHtml(t.title)}</div>
                    ${t.hasFile === false && !offlineIds.has(t.id) ? '<span class="cloud-badge">โหลดเมื่อเล่น</span>' : ''}
                  </div>
                  <div class="track-sub">${escapeHtml(t.artist || 'YouTube')}</div>
                </div>
                <div class="track-duration">${t.duration ? formatTime(t.duration) : '--:--'}</div>
                <div class="track-actions">
                  ${
                    isOwner
                      ? `<button type="button" class="action-btn delete" data-remove-pl-track="${escapeHtml(t.id)}" title="เอาออกจากลิสต์" data-stop-play="true">✕</button>`
                      : ''
                  }
                </div>
              </div>
            `
              )
              .join('')}</div>`
      }
    `;

    container.onclick = async (e) => {
      const rmBtn = e.target.closest('[data-remove-pl-track]');
      if (rmBtn && isOwner) {
        e.stopPropagation();
        const tid = rmBtn.getAttribute('data-remove-pl-track');
        await fetch(`/api/playlists/${encodeURIComponent(pl.id)}/tracks/${encodeURIComponent(tid)}`, {
          method: 'DELETE',
        });
        await fetchMyPlaylists();
        return;
      }

      const cloneBtn = e.target.closest('[data-clone-pl]');
      if (cloneBtn) {
        const res = await fetch(`/api/playlists/${encodeURIComponent(pl.id)}/clone`, { method: 'POST' });
        if (res.ok) {
          showBanner(`คัดลอกลิสต์ "${pl.name}" เข้าบัญชีของคุณแล้ว!`, 'success', 4000);
          await fetchTracks();
          await fetchMyPlaylists();
        }
        return;
      }

      if (e.target.closest('[data-start-room-from-detail]')) {
        await createGroupRoom(pl.name, pl.tracks || []);
        return;
      }

      if (e.target.closest('[data-play-first-pl]') && items.length > 0) {
        await playTrackObject(items[0]);
        return;
      }

      const row = e.target.closest('[data-pl-play-idx]');
      if (row) {
        const idx = Number(row.getAttribute('data-pl-play-idx'));
        if (items[idx]) await playTrackObject(items[idx]);
      }
    };
  }

  createPlaylistForm?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const name = newPlaylistName.value.trim();
    if (!name) return;
    try {
      const res = await fetch('/api/playlists', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name, isPublic: newPlaylistPublic.checked }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'สร้างลิสต์ไม่สำเร็จ');
      newPlaylistName.value = '';
      selectedMyPlaylistId = data.playlist.id;
      await fetchMyPlaylists();
      showBanner(`สร้างลิสต์ "${data.playlist.name}" (รหัส ${data.playlist.shareCode}) เรียบร้อย!`, 'success', 3500);
    } catch (err) {
      showBanner(err.message || 'สร้างลิสต์ไม่สำเร็จ', 'error', 4000);
    }
  });

  myPlaylistsGrid?.addEventListener('click', async (e) => {
    const openBtn = e.target.closest('[data-open-my-pl]');
    if (openBtn) {
      selectedMyPlaylistId = openBtn.getAttribute('data-open-my-pl');
      renderMyPlaylists();
      return;
    }

    const shareBtn = e.target.closest('[data-share-pl]');
    if (shareBtn) {
      const code = shareBtn.getAttribute('data-share-pl');
      const link = `${window.location.origin}/?playlist=${encodeURIComponent(code)}`;
      copyText(link, `คัดลอกลิงก์แชร์ลิสต์แล้ว! (รหัส ${code})`);
      return;
    }

    const roomBtn = e.target.closest('[data-room-pl]');
    if (roomBtn) {
      const id = roomBtn.getAttribute('data-room-pl');
      const pl = myPlaylists.find((p) => p.id === id);
      if (pl) await createGroupRoom(pl.name, pl.tracks || []);
      return;
    }

    const toggleBtn = e.target.closest('[data-toggle-pub]');
    if (toggleBtn) {
      const id = toggleBtn.getAttribute('data-toggle-pub');
      const pl = myPlaylists.find((p) => p.id === id);
      if (!pl) return;
      await fetch(`/api/playlists/${encodeURIComponent(id)}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ isPublic: !pl.isPublic }),
      });
      await fetchMyPlaylists();
      return;
    }

    const delBtn = e.target.closest('[data-del-pl]');
    if (delBtn) {
      const id = delBtn.getAttribute('data-del-pl');
      await fetch(`/api/playlists/${encodeURIComponent(id)}`, { method: 'DELETE' });
      if (selectedMyPlaylistId === id) selectedMyPlaylistId = null;
      await fetchMyPlaylists();
      showBanner('ลบลิสต์เพลงแล้ว', 'info', 2500);
    }
  });

  // Add Track to Playlist Modal
  async function openAddToPlaylist(track) {
    pendingTrackForPlaylist = track;
    await fetchMyPlaylists();
    if (myPlaylists.length === 0) {
      addToPlaylistBody.innerHTML =
        '<p class="hint">คุณยังไม่มีลิสต์เพลง กรุณาไปที่แท็บ "ลิสต์เพลง (Playlist)" เพื่อสร้างลิสต์ก่อนครับ</p>';
    } else {
      addToPlaylistBody.innerHTML = `
        <p class="hint">เลือกที่ต้องการเพิ่มเพลง: <strong>${escapeHtml(track.title)}</strong></p>
        <div class="stack-form">
          ${myPlaylists
            .map(
              (pl) => `
            <button type="button" class="btn-secondary full-width" data-pick-pl="${escapeHtml(pl.id)}">
              + ${escapeHtml(pl.name)} (${pl.trackCount || 0} เพลง)
            </button>
          `
            )
            .join('')}
        </div>
      `;
    }
    addToPlaylistModal.classList.remove('hidden');
  }

  closeAddToPlBtn?.addEventListener('click', () => addToPlaylistModal.classList.add('hidden'));
  addToPlaylistModal?.addEventListener('click', (e) => {
    if (e.target === addToPlaylistModal) addToPlaylistModal.classList.add('hidden');
  });

  addToPlaylistBody?.addEventListener('click', async (e) => {
    const btn = e.target.closest('[data-pick-pl]');
    if (!btn || !pendingTrackForPlaylist) return;
    const plId = btn.getAttribute('data-pick-pl');
    const res = await fetch(`/api/playlists/${encodeURIComponent(plId)}/tracks`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ trackId: pendingTrackForPlaylist.id, track: pendingTrackForPlaylist }),
    });
    if (res.ok) {
      addToPlaylistModal.classList.add('hidden');
      await fetchMyPlaylists();
      showBanner(`เพิ่ม "${pendingTrackForPlaylist.title}" เข้าลิสต์แล้ว!`, 'success', 3000);
    }
  });

  // --- Share Track & Explore Public Playlists ---
  async function shareTrack(trackId) {
    try {
      const res = await fetch('/api/share/track', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ trackId }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'แชร์เพลงไม่สำเร็จ');
      const link = `${window.location.origin}/?shareTrack=${encodeURIComponent(data.share.code)}`;
      copyText(link, `คัดลอกลิงก์แชร์เพลงแล้ว! (รหัส ${data.share.code})`);
    } catch (err) {
      showBanner(err.message || 'แชร์เพลงไม่สำเร็จ', 'error', 3500);
    }
  }

  async function fetchPublicPlaylists(query = '') {
    try {
      const res = await fetch(`/api/playlists/public?q=${encodeURIComponent(query)}`);
      if (res.ok) {
        const data = await res.json();
        publicPlaylists = Array.isArray(data.playlists) ? data.playlists : [];
      }
    } catch {}
    renderPublicPlaylists();
  }

  function renderPublicPlaylists() {
    if (publicPlaylists.length === 0) {
      publicPlaylistsGrid.innerHTML =
        '<div class="empty-state"><p>ยังไม่มีลิสต์เพลงสาธารณะ ลองเปิดลิสต์ของคุณเป็น "สาธารณะ" หรือใส่รหัสแชร์จากเพื่อนด้านบน</p></div>';
      return;
    }
    publicPlaylistsGrid.innerHTML = publicPlaylists
      .map(
        (pl) => `
      <div class="playlist-card">
        <div class="playlist-card-head">
          <h3>${escapeHtml(pl.name)}</h3>
          <span class="pill online">${pl.trackCount || 0} เพลง</span>
        </div>
        <div class="playlist-card-meta">โดย ${escapeHtml(pl.ownerDisplayName)} (@${escapeHtml(pl.ownerUsername)}) • รหัส ${escapeHtml(pl.shareCode)}</div>
        <div class="playlist-card-actions">
          <button type="button" class="btn-primary" data-open-pub-pl="${escapeHtml(pl.id)}">เปิดฟังลิสต์นี้</button>
          <button type="button" class="btn-secondary" data-clone-pub-pl="${escapeHtml(pl.id)}">คัดลอกเข้าบัญชีฉัน</button>
        </div>
      </div>
    `
      )
      .join('');
  }

  async function openShareCode(raw) {
    const val = String(raw || '').trim();
    if (!val) {
      await fetchPublicPlaylists('');
      return;
    }
    const upper = val.toUpperCase();
    sharedTrackPreview.classList.add('hidden');

    if (upper.startsWith('PL-')) {
      const res = await fetch(`/api/playlists/code/${encodeURIComponent(upper)}`);
      const data = await res.json();
      if (!res.ok) {
        showBanner(data.error || 'ไม่พบลิสต์เพลงรหัสนี้', 'error', 4000);
        return;
      }
      selectedPublicPlaylist = data.playlist;
      renderPlaylistDetail(selectedPublicPlaylist, publicPlaylistDetail, false);
      return;
    }

    if (upper.startsWith('TR-')) {
      const res = await fetch(`/api/share/track/${encodeURIComponent(upper)}`);
      const data = await res.json();
      if (!res.ok) {
        showBanner(data.error || 'ไม่พบเพลงรหัสนี้', 'error', 4000);
        return;
      }
      const sh = data.share;
      sharedTrackPreview.classList.remove('hidden');
      sharedTrackPreview.innerHTML = `
        <div class="section-header" style="margin-bottom:0;">
          <div>
            <h3>เพลงที่แชร์: ${escapeHtml(sh.track.title)}</h3>
            <p class="subtext">${escapeHtml(sh.track.artist)} • แชร์โดย ${escapeHtml(sh.ownerDisplayName)}</p>
          </div>
          <div class="library-tools">
            <button type="button" id="playSharedTrackBtn" class="btn-primary">เล่นเลย</button>
            <button type="button" id="importSharedTrackBtn" class="btn-secondary">+ เพิ่มเข้าคลังฉัน</button>
          </div>
        </div>
      `;
      document.getElementById('playSharedTrackBtn').onclick = () => playTrackObject(sh.track);
      document.getElementById('importSharedTrackBtn').onclick = async () => {
        const imp = await fetch(`/api/share/track/${encodeURIComponent(sh.code)}/import`, { method: 'POST' });
        if (imp.ok) {
          await fetchTracks();
          showBanner(`เพิ่ม "${sh.track.title}" เข้าคลังของคุณแล้ว!`, 'success', 3500);
        }
      };
      return;
    }

    if (upper.startsWith('RM-')) {
      switchView('group');
      await joinGroupRoom(upper);
      return;
    }

    await fetchPublicPlaylists(val);
  }

  openCodeForm?.addEventListener('submit', async (e) => {
    e.preventDefault();
    await openShareCode(shareCodeInput.value);
  });

  publicPlaylistsGrid?.addEventListener('click', async (e) => {
    const openBtn = e.target.closest('[data-open-pub-pl]');
    if (openBtn) {
      const id = openBtn.getAttribute('data-open-pub-pl');
      selectedPublicPlaylist = publicPlaylists.find((p) => p.id === id);
      if (selectedPublicPlaylist) {
        renderPlaylistDetail(selectedPublicPlaylist, publicPlaylistDetail, false);
      }
      return;
    }

    const cloneBtn = e.target.closest('[data-clone-pub-pl]');
    if (cloneBtn) {
      const id = cloneBtn.getAttribute('data-clone-pub-pl');
      const res = await fetch(`/api/playlists/${encodeURIComponent(id)}/clone`, { method: 'POST' });
      if (res.ok) {
        await fetchTracks();
        await fetchMyPlaylists();
        showBanner('คัดลอกลิสต์เพลงเข้าบัญชีของคุณแล้ว!', 'success', 3500);
      }
    }
  });

  // --- Group Listening Rooms (SSE Real-Time Sync) ---
  function populateRoomTrackSelect() {
    if (!roomAddTrackSelect) return;
    if (tracks.length === 0) {
      roomAddTrackSelect.innerHTML = '<option value="">-- ยังไม่มีเพลงในคลัง --</option>';
      return;
    }
    roomAddTrackSelect.innerHTML = tracks
      .map((t) => `<option value="${escapeHtml(t.id)}">${escapeHtml(t.title)}</option>`)
      .join('');
  }

  async function sendRoomAction(body) {
    if (!activeRoom) return;
    await fetch(`/api/rooms/${encodeURIComponent(activeRoom.code)}/action`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    }).catch(() => {});
  }

  async function applyRoomState(state) {
    activeRoom = state;
    roomLobby.classList.add('hidden');
    activeRoomPanel.classList.remove('hidden');
    roomLiveDot.classList.remove('hidden');

    roomTitleText.textContent = state.name;
    roomCodeText.textContent = state.code;
    roomMemberCount.textContent = String((state.members || []).length);

    roomMembersList.innerHTML = (state.members || [])
      .map((m) => `<span class="member-chip">${escapeHtml(m.displayName || m.username)}</span>`)
      .join('');

    roomQueueList.innerHTML =
      (state.queue || []).length === 0
        ? '<p class="subtext">ยังไม่มีเพลงในคิว เลือกเพลงด้านบนแล้วกด "+ เพิ่มเข้าคิว"</p>'
        : (state.queue || [])
            .map(
              (t, idx) => `
            <div class="track-row ${idx === state.currentIndex ? 'active' : ''}" data-room-q-idx="${idx}">
              <div class="track-index">${idx === state.currentIndex ? '▶' : idx + 1}</div>
              <div class="track-thumb">${t.thumbnail ? `<img src="${escapeHtml(t.thumbnail)}" alt="" />` : '<span>♪</span>'}</div>
              <div class="track-info">
                <div class="track-title">${escapeHtml(t.title)}</div>
                <div class="track-sub">${escapeHtml(t.artist || '')}${t.addedBy ? ` • เพิ่มโดย ${escapeHtml(t.addedBy)}` : ''}</div>
              </div>
              <div class="track-duration">${t.duration ? formatTime(t.duration) : '--:--'}</div>
              <div></div>
            </div>
          `
            )
            .join('');

    roomChatBox.innerHTML = (state.messages || [])
      .map((m) => `<div class="chat-msg"><strong>${escapeHtml(m.sender)}:</strong> ${escapeHtml(m.text)}</div>`)
      .join('');
    roomChatBox.scrollTop = roomChatBox.scrollHeight;

    // Sync audio playback with room state
    const track = state.currentTrack;
    if (!track) return;

    const trackKey = `${state.code}:${state.currentIndex}:${track.id}`;
    if (trackKey !== lastSyncedTrackKey) {
      lastSyncedTrackKey = trackKey;
      await playTrackObject(track, { startAt: state.position || 0, autoPlay: state.isPlaying });
    } else {
      const eng = window.PlayerEngine;
      if (state.isPlaying && eng?.isPaused()) {
        eng.play();
      } else if (!state.isPlaying && !eng?.isPaused()) {
        eng.pause();
      }
      if (Number.isFinite(state.position) && Math.abs((eng?.getTime() || 0) - state.position) > 2.5) {
        eng?.seek(state.position);
      }
    }
  }

  function connectRoomSSE(code) {
    if (roomEventSource) {
      roomEventSource.close();
      roomEventSource = null;
    }
    roomEventSource = new EventSource(`/api/rooms/${encodeURIComponent(code)}/events`);
    roomEventSource.addEventListener('state', (ev) => {
      try {
        const state = JSON.parse(ev.data);
        applyRoomState(state);
      } catch {}
    });
  }

  async function createGroupRoom(name = '', initialTracks = []) {
    try {
      const res = await fetch('/api/rooms', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name, tracks: initialTracks }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'สร้างห้องไม่สำเร็จ');
      switchView('group');
      lastSyncedTrackKey = '';
      await applyRoomState(data.room);
      connectRoomSSE(data.room.code);
      showBanner(`สร้างห้อง "${data.room.name}" รหัส ${data.room.code} แล้ว!`, 'success', 4000);
    } catch (err) {
      showBanner(err.message || 'สร้างห้องไม่สำเร็จ', 'error', 4000);
    }
  }

  async function joinGroupRoom(code) {
    const clean = String(code || '').trim().toUpperCase();
    if (!clean) return;
    try {
      const res = await fetch(`/api/rooms/${encodeURIComponent(clean)}`);
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'ไม่พบห้องรหัสนี้');
      switchView('group');
      lastSyncedTrackKey = '';
      await applyRoomState(data.room);
      connectRoomSSE(data.room.code);
      showBanner(`เข้าห้อง "${data.room.name}" เรียบร้อย!`, 'success', 3500);
    } catch (err) {
      showBanner(err.message || 'เข้าห้องไม่สำเร็จ', 'error', 4000);
    }
  }

  function leaveGroupRoom() {
    if (roomEventSource) {
      roomEventSource.close();
      roomEventSource = null;
    }
    activeRoom = null;
    lastSyncedTrackKey = '';
    activeRoomPanel.classList.add('hidden');
    roomLobby.classList.remove('hidden');
    roomLiveDot.classList.add('hidden');
  }

  createRoomForm?.addEventListener('submit', async (e) => {
    e.preventDefault();
    await createGroupRoom(newRoomNameInput.value.trim(), tracks.slice(0, 10));
    newRoomNameInput.value = '';
  });

  joinRoomForm?.addEventListener('submit', async (e) => {
    e.preventDefault();
    await joinGroupRoom(joinRoomCodeInput.value);
    joinRoomCodeInput.value = '';
  });

  leaveRoomBtn?.addEventListener('click', leaveGroupRoom);

  copyRoomLinkBtn?.addEventListener('click', () => {
    if (!activeRoom) return;
    const link = `${window.location.origin}/?room=${encodeURIComponent(activeRoom.code)}`;
    copyText(link, `คัดลอกลิงก์ชวนเพื่อนเข้าห้องแล้ว! (รหัส ${activeRoom.code})`);
  });

  roomAddTrackBtn?.addEventListener('click', async () => {
    const tid = roomAddTrackSelect.value;
    const t = tracks.find((item) => item.id === tid);
    if (!t) return;
    await sendRoomAction({ action: 'add_track', track: t });
  });

  roomQueueList?.addEventListener('click', async (e) => {
    const row = e.target.closest('[data-room-q-idx]');
    if (!row) return;
    const idx = Number(row.getAttribute('data-room-q-idx'));
    await sendRoomAction({ action: 'play', index: idx, position: 0 });
  });

  roomChatForm?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const text = roomChatInput.value.trim();
    if (!text) return;
    roomChatInput.value = '';
    await sendRoomAction({ action: 'chat', text });
  });

  // Handle incoming share/room URL query params after login
  async function handleUrlParams() {
    const params = new URLSearchParams(window.location.search);
    const plCode = params.get('playlist');
    const trCode = params.get('shareTrack');
    const rmCode = params.get('room');
    if (plCode) {
      switchView('explore');
      shareCodeInput.value = plCode;
      await openShareCode(plCode);
    } else if (trCode) {
      switchView('explore');
      shareCodeInput.value = trCode;
      await openShareCode(trCode);
    } else if (rmCode) {
      switchView('group');
      await joinGroupRoom(rmCode);
    }
  }

  return {
    async onUserReady() {
      await fetchMyPlaylists();
      await tryAutoRestoreFromLocal();
      populateRoomTrackSelect();
      await handleUrlParams();
    },
    onTracksUpdated() {
      saveLocalBackup();
      populateRoomTrackSelect();
    },
    onLogout() {
      leaveGroupRoom();
      myPlaylists = [];
      publicPlaylists = [];
      selectedMyPlaylistId = null;
    },
    openAddToPlaylist,
    shareTrack,
    isInRoom() {
      return Boolean(activeRoom);
    },
    toggleRoomPlayPause() {
      if (!activeRoom) return;
      const curPos = window.PlayerEngine ? window.PlayerEngine.getTime() : audio.currentTime || 0;
      if (activeRoom.isPlaying) {
        sendRoomAction({ action: 'pause', position: curPos });
      } else {
        sendRoomAction({ action: 'play', position: curPos });
      }
    },
    roomNext() {
      sendRoomAction({ action: 'next' });
    },
    roomSeek(position) {
      sendRoomAction({ action: 'seek', position });
    },
  };
})();
