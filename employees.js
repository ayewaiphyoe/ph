/* ============================================================
   employees.js — 社員管理ページロジック
   担当：
     ピョー ：認証・パスワード検証・権限制御
     シン  ：社員情報の取得・登録・更新・履歴記録
     チュー ：CSV出力・検索フィルタ
     クオン ：部署関連付け・削除UI・誤操作防止
   ============================================================ */

/* 【ピョー担当】認証チェック（管理者のみアクセス可） */
const session = requireAuth(['ADMIN']);
let editMode = false;
let editId   = null;

/* ===== 初期化 ===== */
document.getElementById('nav-name').textContent = `${session.employeeName}（${session.role}）`;

/* 【クオン担当】部署セレクト生成（社員と部署を関連付ける） */
function buildDeptOptions(selectId, selected) {
  const sel = document.getElementById(selectId);
  sel.innerHTML = selectId === 'q-dept' ? '<option value="">全部署</option>' : '';
  getDepts().forEach(d => {
    const opt = document.createElement('option');
    opt.value = d.departmentId;
    opt.textContent = d.departmentName;
    if (d.departmentId === selected) opt.selected = true;
    sel.appendChild(opt);
  });
}
buildDeptOptions('q-dept');
buildDeptOptions('m-dept');

/* 【シン担当】古いデータ削除（90日以上前の論理削除データを完全削除） */
purgeOldData();

renderTable();

/* ----------------------------------------------------------
   【シン担当】テーブル描画
   機能：社員情報を取得・削除データを非表示
   ---------------------------------------------------------- */
function renderTable() {
  const q     = document.getElementById('q-name').value.trim().toLowerCase();
  const qDept = document.getElementById('q-dept').value;
  const qRole = document.getElementById('q-role').value;

  /* 削除データを非表示 */
  const users = getUsers()
    .filter(u => !u.deleted)
    .filter(u => {
      if (q && !u.employeeName.toLowerCase().includes(q)) return false;
      if (qDept && u.departmentId !== qDept) return false;
      if (qRole && u.role !== qRole) return false;
      return true;
    });

  const tbody = document.getElementById('emp-tbody');
  tbody.innerHTML = '';
  document.getElementById('empty-emp').style.display = users.length ? 'none' : 'block';

  users.forEach(u => {
    const tr = document.createElement('tr');
    tr.innerHTML = `
      <td>${u.employeeId}</td>
      <td>${u.employeeName}</td>
      <td>${deptName(u.departmentId)}</td>
      <td><span class="badge ${u.role === 'ADMIN' ? 'badge-admin' : 'badge-user'}">${u.role}</span></td>
      <td>${fmtDate(u.createdAt)}</td>
      <td>
        <div class="td-actions">
          <button class="btn btn-secondary btn-sm" onclick="openEditModal('${u.employeeId}')">編集</button>
          <button class="btn btn-danger btn-sm"    onclick="confirmDelete('${u.employeeId}')">削除</button>
        </div>
      </td>
    `;
    tbody.appendChild(tr);
  });
}

/* 【チュー担当】検索クリア */
function clearSearch() {
  document.getElementById('q-name').value = '';
  document.getElementById('q-dept').value = '';
  document.getElementById('q-role').value = '';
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
function showModalBanner(msg) {
  document.getElementById('modal-banner-msg').textContent = msg;
  document.getElementById('modal-banner').classList.add('show');
}

/* ----------------------------------------------------------
   【ピョー担当】フィールドバリデーション
   機能：入力エラー時にメッセージ表示＋最初の項目にフォーカス
   ---------------------------------------------------------- */
function clearModalErrs() {
  ['m-id','m-name','m-dept','m-pw','m-pw2'].forEach(id => {
    const el = document.getElementById(id);
    if (el) el.classList.remove('invalid');
  });
  ['err-m-id','err-m-name','err-m-dept','err-m-pw','err-m-pw2'].forEach(id => {
    const el = document.getElementById(id);
    if (el) el.classList.remove('show');
  });
  document.getElementById('modal-banner').classList.remove('show');
}

function setErr(inputId, errId, msg) {
  const el  = document.getElementById(inputId);
  const err = document.getElementById(errId);
  if (el)  el.classList.add('invalid');
  if (err) { err.textContent = msg; err.classList.add('show'); }
  return el;
}

/* ----------------------------------------------------------
   【シン担当】新規登録モーダル
   ---------------------------------------------------------- */
function openAddModal() {
  editMode = false; editId = null;
  document.getElementById('modal-emp-title').textContent  = '社員を登録';
  document.getElementById('modal-save-btn').textContent   = '登録する';
  document.getElementById('m-id').disabled                = false;
  document.getElementById('pw-field').style.display       = '';
  document.getElementById('pw-confirm-field').style.display = '';
  ['m-id','m-name','m-pw','m-pw2'].forEach(id => document.getElementById(id).value = '');
  document.getElementById('m-role').value = 'USER';
  buildDeptOptions('m-dept');
  clearModalErrs();
  openModal('modal-emp');
  setTimeout(() => document.getElementById('m-id').focus(), 100);
}

/* 【シン担当】編集モーダル（社員情報を更新する） */
function openEditModal(employeeId) {
  editMode = true; editId = employeeId;
  const u = getUsers().find(u => u.employeeId === employeeId);
  if (!u) return;
  document.getElementById('modal-emp-title').textContent    = `社員を編集：${u.employeeName}`;
  document.getElementById('modal-save-btn').textContent     = '更新する';
  document.getElementById('m-id').value                     = u.employeeId;
  document.getElementById('m-id').disabled                  = true;
  document.getElementById('m-name').value                   = u.employeeName;
  document.getElementById('m-role').value                   = u.role;
  document.getElementById('pw-field').style.display         = 'none';
  document.getElementById('pw-confirm-field').style.display = 'none';
  buildDeptOptions('m-dept', u.departmentId);
  clearModalErrs();
  openModal('modal-emp');
  setTimeout(() => document.getElementById('m-name').focus(), 100);
}

/* ----------------------------------------------------------
   【シン・ピョー担当】社員保存（登録・更新）
   ---------------------------------------------------------- */
async function saveEmployee() {
  clearModalErrs();
  const id   = document.getElementById('m-id').value.trim();
  const name = document.getElementById('m-name').value.trim();
  const dept = document.getElementById('m-dept').value;
  const role = document.getElementById('m-role').value;
  const pw   = document.getElementById('m-pw').value;
  const pw2  = document.getElementById('m-pw2').value;

  let firstFocus = null;
  const err = (iid, eid, msg) => {
    const el = setErr(iid, eid, msg);
    if (!firstFocus) firstFocus = el;
  };

  if (!editMode) {
    if (!id)   err('m-id',   'err-m-id',   '社員IDを入力してください');
    if (!name) err('m-name', 'err-m-name', '氏名を入力してください');
    if (!dept) err('m-dept', 'err-m-dept', '部署を選択してください');

    /* 【ピョー担当】パスワード形式を強制 */
    if (!pw) {
      err('m-pw', 'err-m-pw', 'パスワードを入力してください');
    } else {
      const fmtErr = validatePasswordFormat(pw);
      if (fmtErr) err('m-pw', 'err-m-pw', fmtErr);
      else if (pw !== pw2) err('m-pw2', 'err-m-pw2', 'パスワードが一致しません');
    }

    /* ID重複チェック */
    if (id && getUsers().find(u => u.employeeId === id)) {
      err('m-id', 'err-m-id', 'この社員IDは既に使用されています');
    }
  } else {
    if (!name) err('m-name', 'err-m-name', '氏名を入力してください');
    if (!dept) err('m-dept', 'err-m-dept', '部署を選択してください');
  }

  /* 最初のエラー項目にフォーカス */
  if (firstFocus) { firstFocus.focus(); return; }

  const users = getUsers();
  if (!editMode) {
    const hash = await hashPassword(pw);
    users.push({
      employeeId: id, employeeName: name,
      departmentId: dept, passwordHash: hash, role,
      createdAt: now(), updatedAt: now(), deleted: false,
    });
    saveUsers(users);
    /* 【シン担当】操作履歴を記録 */
    logHistory('EMP_ADD', id, `name=${name}`);
    showPageBanner('success', `社員「${name}」を登録しました`);
  } else {
    const idx = users.findIndex(u => u.employeeId === editId);
    if (idx >= 0) {
      users[idx] = { ...users[idx], employeeName: name, departmentId: dept, role, updatedAt: now() };
      saveUsers(users);
      logHistory('EMP_EDIT', editId, `name=${name}`);
      showPageBanner('success', `社員「${name}」を更新しました`);
    }
  }

  closeModal('modal-emp');
  renderTable();
}

/* ----------------------------------------------------------
   【クオン担当】削除確認（誤操作防止・削除操作UIを提供）
   機能：不要データを削除・削除データを非表示
   ---------------------------------------------------------- */
function confirmDelete(employeeId) {
  const u = getUsers().find(u => u.employeeId === employeeId);
  document.getElementById('delete-msg').textContent =
    `「${u?.employeeName}（${employeeId}）」を削除しますか？`;
  document.getElementById('confirm-delete-btn').onclick = () => doDelete(employeeId);
  openModal('modal-delete');
}

function doDelete(employeeId) {
  const users = getUsers();
  const idx   = users.findIndex(u => u.employeeId === employeeId);
  if (idx >= 0) {
    /* 論理削除（削除データを非表示・90日後に完全削除） */
    users[idx].deleted   = true;
    users[idx].updatedAt = now();
    saveUsers(users);
    /* 【シン担当】操作履歴を記録 */
    logHistory('EMP_DELETE', employeeId, '論理削除');
  }
  closeModal('modal-delete');
  renderTable();
  showPageBanner('success', '社員を削除しました（90日後に完全削除）');
}

/* ----------------------------------------------------------
   【チュー担当】CSV出力
   機能：データをCSV形式で生成・項目名を付与・ユーザ操作で出力可能
   ---------------------------------------------------------- */
function exportEmployeesCSV() {
  const users   = getUsers().filter(u => !u.deleted);
  const headers = ['社員ID', '氏名', '部署', '権限', '作成日'];
  const rows    = users.map(u => [
    u.employeeId, u.employeeName, deptName(u.departmentId), u.role, fmtDate(u.createdAt)
  ]);
  exportCSV(headers, rows, `employees_${new Date().toISOString().slice(0,10)}.csv`);
  logHistory('CSV_EXPORT', 'employees', `${rows.length}件`);
}
