const form = document.getElementById('internshipForm');
const list = document.getElementById('adminInternshipList');
const status = document.getElementById('adminStatus');
const retryButton = document.getElementById('adminRetry');
const editingId = document.getElementById('id');
const saveButton = document.getElementById('saveInternship');
const cancelButton = document.getElementById('cancelEdit');
const logoutButton = document.getElementById('adminLogout');

async function checkAdminSession() {
  try {
    const response = await fetch('/api/admin/session', { credentials: 'same-origin', cache: 'no-store' });
    if (!response.ok) {
      window.location.replace('/admin-login.html');
      return false;
    }
    return true;
  } catch (_) {
    showStatus('Could not verify the admin session. Check the server connection.', true);
    retryButton.hidden = false;
    return false;
  }
}

async function adminRequest(path, options) {
  try {
    return await InternshipBoard.apiRequest(path, options);
  } catch (error) {
    if (error.status === 401) window.location.replace('/admin-login.html');
    throw error;
  }
}

function showStatus(message, isError = false) {
  status.textContent = message;
  status.setAttribute('role', isError ? 'alert' : 'status');
}

async function loadAdminInternships() {
  retryButton.hidden = true;
  retryButton.disabled = true;
  showStatus('Loading internships…');
  try {
    const records = await InternshipBoard.loadInternships();
    list.replaceChildren();
    records.forEach((record) => {
      const item = document.createElement('li');
      const card = document.createElement('article');
      card.className = 'internship-card';
      const heading = document.createElement('h3');
      heading.textContent = record.title;
      const facts = document.createElement('p');
      facts.textContent = `${record.id} · ${record.domain} · ${record.mode} · ${record.duration_weeks} weeks · ${record.openings} openings`;
      const edit = document.createElement('button');
      edit.type = 'button'; edit.className = 'secondary-button'; edit.textContent = 'Edit';
      edit.addEventListener('click', () => beginEdit(record));
      const remove = document.createElement('button');
      remove.type = 'button'; remove.className = 'secondary-button'; remove.textContent = 'Delete';
      remove.addEventListener('click', () => deleteRecord(record));
      card.append(heading, facts, edit, document.createTextNode(' '), remove);
      item.append(card); list.append(item);
    });
    document.getElementById('adminEmpty').hidden = records.length > 0;
    showStatus(`${records.length} internship record${records.length === 1 ? '' : 's'} loaded.`);
  } catch (error) {
    showStatus(error.message || 'Could not load internships.', true);
    retryButton.hidden = false;
  } finally {
    retryButton.disabled = false;
  }
}

function beginEdit(record) {
  for (const field of ['title','domain','mode','location','duration_weeks','openings','stipend','qualification','description']) form.elements[field].value = record[field] ?? '';
  form.elements.id.value = record.id;
  form.elements.skills.value = (record.skills || []).join(', ');
  form.elements.applications_open.checked = Boolean(record.applications_open);
  editingId.readOnly = true;
  saveButton.textContent = 'Save changes';
  cancelButton.hidden = false;
  document.getElementById('internshipFormTitle').textContent = `Edit ${record.id}`;
  form.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

function clearEdit() {
  editingId.readOnly = false;
  saveButton.textContent = 'Create internship';
  cancelButton.hidden = true;
  document.getElementById('internshipFormTitle').textContent = 'Add an internship';
}

async function deleteRecord(record) {
  if (!window.confirm(`Delete “${record.title}”? Any applications for it will also be deleted.`)) return;
  try {
    await adminRequest(`/internships/${encodeURIComponent(record.id)}`, { method: 'DELETE' });
    showStatus(`${record.title} deleted.`);
    await loadAdminInternships();
  } catch (error) { showStatus(error.message || 'Could not delete internship.', true); }
}

form.addEventListener('submit', async (event) => {
  event.preventDefault();
  const data = Object.fromEntries(new FormData(form).entries());
  data.duration_weeks = Number(data.duration_weeks);
  data.openings = Number(data.openings);
  data.skills = data.skills.split(',').map((value) => value.trim()).filter(Boolean);
  data.applications_open = form.elements.applications_open.checked;
  const id = data.id;
  try {
    if (id) {
      delete data.id;
      await adminRequest(`/internships/${encodeURIComponent(id)}`, { method: 'PUT', body: JSON.stringify(data) });
      showStatus('Internship updated.');
    } else {
      delete data.id;
      const created = await adminRequest('/internships', { method: 'POST', body: JSON.stringify(data) });
      showStatus(`Internship ${created.id} created.`);
    }
    form.reset(); clearEdit(); await loadAdminInternships();
  } catch (error) {
    const detailsText = error.details?.length ? ` (${error.details.map((d) => d.message).join('; ')})` : '';
    showStatus(`${error.message || 'Could not save internship.'}${detailsText}`, true);
  }
});

cancelButton.addEventListener('click', () => { form.reset(); clearEdit(); showStatus('Edit cancelled.'); });
form.addEventListener('reset', clearEdit);
retryButton.addEventListener('click', async () => {
  if (await checkAdminSession()) await loadAdminInternships();
});

checkAdminSession().then((authenticated) => {
  if (!authenticated) return;
  loadAdminInternships();
  window.setInterval(checkAdminSession, 30000);
});

logoutButton.addEventListener('click', async () => {
  logoutButton.disabled = true;
  try {
    await fetch('/api/admin/logout', { method: 'POST', credentials: 'same-origin', cache: 'no-store' });
  } finally {
    window.location.replace('/admin-login.html');
  }
});
