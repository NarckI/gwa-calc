/* Toolbar popup: version, what's new and the source code link. */
document.getElementById('version').textContent = chrome.runtime.getManifest().version;
document.getElementById('source').href = window.CTUNews.repo;
document.getElementById('news').append(...window.CTUNews.items.map((text) => {
  const li = document.createElement('li');
  li.textContent = text;
  return li;
}));
