/* ============================================================
   login.js — ログイン画面ロジック
   担当：ピョー
   機能：ユーザが認証情報を入力できる画面を提供
         入力された認証情報をサーバ側で検証
         認証失敗時にユーザへ通知
   ============================================================ */

/* 既にログイン済みなら安否画面へ */
if (getSession()) location.href = 'anpi.html';

/* ----------------------------------------------------------
   【ピョー担当】ロール切り替え（USER / ADMIN タブ）
   ---------------------------------------------------------- */
function switchRole(role) {
  document.getElementById('selected-role').value = role;

  /* タブのactive切り替え */
  document.getElementById('tab-user').classList.toggle('active', role === 'USER');
  document.getElementById('tab-admin').classList.toggle('active', role === 'ADMIN');

  /* ロール説明の切り替え */
  document.getElementById('role-desc-user').style.display  = role === 'USER'  ? '' : 'none';
  document.getElementById('role-desc-admin').style.display = role === 'ADMIN' ? '' : 'none';

  /* ページ全体の色テーマ切り替え */
  document.body.classList.toggle('admin-mode', role === 'ADMIN');

  clearErrs();
}

/* ----------------------------------------------------------
   【ピョー担当】パスワード表示切替
   ---------------------------------------------------------- */
document.getElementById('togglePw').addEventListener('click', () => {
  const inp     = document.getElementById('password');
  const showing = inp.type === 'text';
  inp.type      = showing ? 'password' : 'text';
  document.getElementById('eye').textContent = showing ? '👁' : '🙈';
});

/* ----------------------------------------------------------
   【ピョー担当】エラーバナー制御
   ---------------------------------------------------------- */
function showError(msg) {
  document.getElementById('banner-error-msg').textContent = msg;
  document.getElementById('banner-error').classList.add('show');
}
function closeBanner() {
  document.getElementById('banner-error').classList.remove('show');
}

/* ----------------------------------------------------------
   【ピョー担当】フィールドエラー制御
   機能：入力エラーが発生した場合、エラーメッセージを表示し
         最初のエラー項目にフォーカスを当てる
   ---------------------------------------------------------- */
function setErr(inputId, errId, msg) {
  const el  = document.getElementById(inputId);
  const err = document.getElementById(errId);
  el.classList.add('invalid');
  err.textContent = msg;
  err.classList.add('show');
  return el;
}

function clearErrs() {
  ['employeeId', 'password'].forEach(id => document.getElementById(id).classList.remove('invalid'));
  ['err-id', 'err-pw'].forEach(id => document.getElementById(id).classList.remove('show'));
  closeBanner();
}

/* ----------------------------------------------------------
   【ピョー担当】ログイン処理
   ---------------------------------------------------------- */
async function doLogin() {
  clearErrs();

  const id         = document.getElementById('employeeId').value.trim();
  const pw         = document.getElementById('password').value;
  const roleFilter = document.getElementById('selected-role').value;

  let firstFocus = null;

  /* バリデーション：最初のエラー項目にフォーカス */
  if (!id) {
    firstFocus = setErr('employeeId', 'err-id', '社員IDを入力してください');
  }
  if (!pw) {
    const el = setErr('password', 'err-pw', 'パスワードを入力してください');
    if (!firstFocus) firstFocus = el;
  } else {
    const fmtErr = validatePasswordFormat(pw);
    if (fmtErr) {
      const el = setErr('password', 'err-pw', fmtErr);
      if (!firstFocus) firstFocus = el;
    }
  }

  if (firstFocus) { firstFocus.focus(); return; }

  /* ローディング表示 */
  const btn = document.getElementById('loginBtn');
  btn.disabled = true;
  document.getElementById('btn-text').style.display = 'none';
  document.getElementById('btn-spin').style.display = 'inline-block';

  /* 認証（roleFilterで選択役割も検証） */
  const result = await login(id, pw, roleFilter);

  btn.disabled = false;
  document.getElementById('btn-text').style.display = '';
  document.getElementById('btn-spin').style.display = 'none';

  if (!result.ok) {
    showError(result.msg);
    document.getElementById('employeeId').classList.add('invalid');
    document.getElementById('password').classList.add('invalid');
    document.getElementById('employeeId').focus();
    return;
  }

  /* 成功 → 安否画面へ遷移 */
  location.href = 'anpi.html';
}

/* Enterキー対応 */
document.addEventListener('keydown', e => { if (e.key === 'Enter') doLogin(); });

/* デモ入力補助 */
function fill(id, pw, role) {
  switchRole(role);
  document.getElementById('employeeId').value = id;
  document.getElementById('password').value   = pw;
  clearErrs();
}
