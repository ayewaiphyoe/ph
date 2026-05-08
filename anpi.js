/* ============================================================
   anpi.js — 安否情報ページロジック
   担当：
     アン  ：安否登録UI・一覧取得・エラー処理
     ピョー ：認証チェック・閲覧範囲制御
     シン  ：データ保存・更新・視覚的表示
     チュー ：CSV出力・検索
   ============================================================ */

/* 【ピョー担当】認証チェック（未ログインはリダイレクト） */
const session = requireAuth();
let editTarget = null;

/* ===== 初期化 ===== */
document.getElementById('nav-name').textContent = `${session.employeeName}（${session.role}）`;

/* 部署セレクト生成 */
getDepts().forEach(d => {
  const opt = document.createElement('option');
  opt.value = d.departmentId;
  opt.textContent = d.departmentName;
  document.getElementById('q-dept').appendChild(opt);
});

renderStats();
renderTable();

/* ----------------------------------------------------------
   【シン担当】サマリカード（情報を視覚的に表示）
   ---------------------------------------------------------- */
function renderStats() {
  const anpi  = getAnpi();
  const users = getUsers().filter(u => !u.deleted);
  const counts = { 安全: 0, 負傷: 0, 危険: 0 };
  anpi.forEach(a => { if (counts[a.status] !== undefined) counts[a.status]++; });
  const unreported = users.length - anpi.length;

  document.getElementById('stat-grid').innerHTML = `
    <div class="stat-card stat-total" ><div class="stat-label">総社員数</div><div class="stat-value">${users.length}</div></div>
    <div class="stat-card stat-safe"  ><div class="stat-label">安全</div><div class="stat-value">${counts['安全']}</div></div>
    <div class="stat-card stat-injured"><div class="stat-label">負傷</div><div class="stat-value">${counts['負傷']}</div></div>
    <div class="stat-card stat-danger" ><div class="stat-label">危険</div><div class="stat-value">${counts['危険']}</div></div>
    <div class="stat-card stat-unknown"><div class="stat-label">未報告</div><div class="stat-value">${unreported}</div></div>
  `;
}

/* ----------------------------------------------------------
   【アン担当】安否一覧テーブル描画
   機能：安否情報を一覧で取得し全体状況を把握可能にする
         閲覧範囲を制御（一般社員は自部署のみ）
   ---------------------------------------------------------- */
function renderTable() {
  const q     = document.getElementById('q-name').value.trim().toLowerCase();
  const qDept = document.getElementById('q-dept').value;
  const qSt   = document.getElementById('q-status').value;

  let users = getUsers().filter(u => !u.deleted);

  /* 【ピョー担当】閲覧範囲制御：一般社員は自分の部署のみ閲覧可能 */
  if (session.role === 'USER') {
    users = users.filter(u => u.departmentId === session.departmentId);
  }

  const anpi = getAnpi();
  const map  = {};
  anpi.forEach(a => { map[a.employeeId] = a; });

  /* 【チュー担当】検索フィルタ */
  const rows = users
    .map(u => ({ user: u, rec: map[u.employeeId] || null }))
    .filter(({ user, rec }) => {
      if (q && !user.employeeName.toLowerCase().includes(q)) return false;
      if (qDept && user.departmentId !== qDept) return false;
      if (qSt) {
        const st = rec ? rec.status : '未報告';
        if (st !== qSt) return false;
      }
      return true;
    });

  const tbody = document.getElementById('anpi-tbody');
  tbody.innerHTML = '';
  document.getElementById('empty-anpi').style.display = rows.length ? 'none' : 'block';

  rows.forEach(({ user, rec }) => {
    const status     = rec ? rec.status : '未報告';
    const badgeClass = { 安全:'badge-safe', 負傷:'badge-injured', 危険:'badge-danger' }[status] || 'badge-unknown';

    /* 【ピョー担当】編集可能ユーザを制限（本人またはADMIN） */
    const canEdit = session.role === 'ADMIN' || user.employeeId === session.employeeId;

    const tr = document.createElement('tr');
    tr.innerHTML = `
      <td>${user.employeeId}</td>
      <td>${user.employeeName}</td>
      <td>${deptName(user.departmentId)}</td>
      <td><span class="badge ${badgeClass}">${status}</span></td>
      <td><div class="anpi-comment">${rec ? (rec.comment || '—') : '—'}</div></td>
      <td>${rec ? fmtDate(rec.updatedAt) : '—'}</td>
      <td>
        <div class="td-actions">
          <button class="btn btn-secondary btn-sm" onclick="openDetail('${user.employeeId}')">詳細</button>
          ${canEdit ? `<button class="btn btn-primary btn-sm" onclick="openEditModal('${user.employeeId}')">編集</button>` : ''}
        </div>
      </td>
    `;
    tbody.appendChild(tr);
  });
}

function clearSearch() {
  document.getElementById('q-name').value   = '';
  document.getElementById('q-dept').value   = '';
  document.getElementById('q-status').value = '';
  renderTable();
}

/* ===== モーダル共通 ===== */
function openModal(id)  { document.getElementById(id).classList.add('show'); }
function closeModal(id) { document.getElementById(id).classList.remove('show'); }

function hideBanner(type) { document.getElementById(`banner-${type}`).classList.remove('show'); }
function showPageBanner(type, msg) {
  document.getElementById(`banner-${type}-msg`).textContent = msg;
  document.getElementById(`banner-${type}`).classList.add('show');
  setTimeout(() => hideBanner(type), 4000);
}

/* ----------------------------------------------------------
   【アン担当】安否登録モーダルを開く（自分の安否）
   機能：ユーザが安否を入力できるUIを提供
   ---------------------------------------------------------- */
function openMyModal() {
  editTarget = session.employeeId;
  document.getElementById('modal-anpi-title').textContent = '自分の安否を登録';
  const rec = getAnpi().find(a => a.employeeId === session.employeeId);
  document.getElementById('m-status').value  = rec ? rec.status  : '';
  document.getElementById('m-comment').value = rec ? rec.comment : '';
  document.getElementById('modal-banner').classList.remove('show');
  clearFieldErrs();
  openModal('modal-anpi');
  /* 最初の入力項目にフォーカス */
  setTimeout(() => document.getElementById('m-status').focus(), 100);
}

/* 【アン担当】編集モーダルを開く（管理者 or 本人） */
function openEditModal(employeeId) {
  const isOwner = employeeId === session.employeeId;
  const isAdmin = session.role === 'ADMIN';
  if (!isOwner && !isAdmin) { alert('編集権限がありません'); return; }

  editTarget = employeeId;
  const u = getUsers().find(u => u.employeeId === employeeId);
  document.getElementById('modal-anpi-title').textContent = `安否を編集：${u?.employeeName}`;
  const rec = getAnpi().find(a => a.employeeId === employeeId);
  document.getElementById('m-status').value  = rec ? rec.status  : '';
  document.getElementById('m-comment').value = rec ? rec.comment : '';
  document.getElementById('modal-banner').classList.remove('show');
  clearFieldErrs();
  openModal('modal-anpi');
  setTimeout(() => document.getElementById('m-status').focus(), 100);
}

function clearFieldErrs() {
  document.getElementById('m-status').classList.remove('invalid');
  document.getElementById('err-status').classList.remove('show');
}

/* ----------------------------------------------------------
   【アン担当】安否保存
   機能：安否情報の登録・更新を可能にする
         入力エラー時はエラーメッセージ表示＋最初の項目にフォーカス
   ---------------------------------------------------------- */
function saveAnpiRecord() {
  clearFieldErrs();
  const status  = document.getElementById('m-status').value;
  const comment = document.getElementById('m-comment').value.trim();

  if (!status) {
    document.getElementById('m-status').classList.add('invalid');
    document.getElementById('err-status').classList.add('show');
    document.getElementById('m-status').focus(); /* 最初のエラー項目にフォーカス */
    return;
  }

  const anpi = getAnpi();
  const idx  = anpi.findIndex(a => a.employeeId === editTarget);
  const rec  = { employeeId: editTarget, status, comment, updatedAt: now() };

  if (idx >= 0) anpi[idx] = rec;
  else anpi.push(rec);
  saveAnpi(anpi);

  /* 【シン担当】操作履歴記録 */
  logHistory('ANPI_SAVE', editTarget, `status=${status}`);

  closeModal('modal-anpi');
  renderStats();
  renderTable();
  showPageBanner('success', '安否情報を保存しました');
}

/* ----------------------------------------------------------
   【アン担当】詳細モーダル
   機能：個別の安否情報を取得・表示
   ---------------------------------------------------------- */
function openDetail(employeeId) {
  const user   = getUsers().find(u => u.employeeId === employeeId);
  const rec    = getAnpi().find(a => a.employeeId === employeeId);
  const status = rec ? rec.status : '未報告';
  const badgeClass = { 安全:'badge-safe', 負傷:'badge-injured', 危険:'badge-danger' }[status] || 'badge-unknown';

  document.getElementById('detail-body').innerHTML = `
    <div class="detail-row"><span class="detail-label">社員ID</span>  <span class="detail-value">${user.employeeId}</span></div>
    <div class="detail-row"><span class="detail-label">氏名</span>    <span class="detail-value">${user.employeeName}</span></div>
    <div class="detail-row"><span class="detail-label">部署</span>    <span class="detail-value">${deptName(user.departmentId)}</span></div>
    <div class="detail-row"><span class="detail-label">状態</span>    <span class="detail-value"><span class="badge ${badgeClass}">${status}</span></span></div>
    <div class="detail-row"><span class="detail-label">コメント</span><span class="detail-value">${rec?.comment || '—'}</span></div>
    <div class="detail-row"><span class="detail-label">更新日時</span><span class="detail-value">${rec ? fmtDate(rec.updatedAt) : '—'}</span></div>
  `;

  /* 【ピョー担当】編集可能ユーザを制限 */
  const canEdit = session.role === 'ADMIN' || employeeId === session.employeeId;
  document.getElementById('detail-footer').innerHTML = canEdit
    ? `<button class="btn btn-secondary" onclick="closeModal('modal-detail')">閉じる</button>
       <button class="btn btn-primary" onclick="closeModal('modal-detail');openEditModal('${employeeId}')">編集</button>`
    : `<button class="btn btn-secondary" onclick="closeModal('modal-detail')">閉じる</button>`;

  openModal('modal-detail');
}

/* ----------------------------------------------------------
   【チュー担当】CSV出力
   機能：データをCSV形式で生成・項目名付与・ユーザ操作で出力可能
   ---------------------------------------------------------- */
function exportAnpiCSV() {
  const users = getUsers().filter(u => !u.deleted);
  const anpi  = getAnpi();
  const map   = {};
  anpi.forEach(a => { map[a.employeeId] = a; });

  const headers = ['社員ID', '氏名', '部署', '状態', 'コメント', '更新日時'];
  const rows = users.map(u => {
    const rec = map[u.employeeId];
    return [
      u.employeeId, u.employeeName, deptName(u.departmentId),
      rec ? rec.status  : '未報告',
      rec ? rec.comment : '',
      rec ? fmtDate(rec.updatedAt) : '',
    ];
  });

  exportCSV(headers, rows, `anpi_${new Date().toISOString().slice(0,10)}.csv`);
  logHistory('CSV_EXPORT', 'anpi', `${rows.length}件`);
}
