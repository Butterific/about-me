const timeline = document.querySelector('[data-timeline]');
function render_timeline(timelineEntries) {
  if (!timeline) {
    return;
  }
  const entries = timelineEntries.filter((entry) =>
    entry && typeof entry.title === 'string' && entry.title.trim()
  );
  if (entries.length === 0) {
    const empty_state = document.createElement('p');
    empty_state.className = 'pstatus';
    empty_state.textContent = 'No timeline updates yet.';
    timeline.replaceChildren(empty_state);
  } else {
    const list = document.createElement('ol');
    list.className = 'timeline-list';

    for (const entry of entries) {
      const item = document.createElement('li');
      item.className = 'timeline-entry';
      item.dataset.current = String(entry.current === true);

      const header = document.createElement('div');
      header.className = 'timeline-entry-header';

      if (typeof entry.date === 'string' && entry.date.trim()) {
        const date = document.createElement('span');
        date.className = 'timeline-date';
        date.textContent = entry.date;
        header.append(date);
      }

      if (entry.current === true) {
        const current = document.createElement('span');
        current.className = 'timeline-current';
        current.textContent = 'Current';
        header.append(current);
      }

      const title = document.createElement('h3');
      title.textContent = entry.title;
      item.append(header, title);

      if (typeof entry.description === 'string' && entry.description.trim()) {
        const description = document.createElement('p');
        description.textContent = entry.description;
        item.append(description);
      }

      if (typeof entry.url === 'string' && entry.url.trim()) {
        const link = document.createElement('a');
        link.className = 'timeline-link';
        link.href = entry.url;
        link.textContent = entry.linkText || 'Read more';
        link.target = '_blank';
        link.rel = 'noopener noreferrer';
        item.append(link);
      }

      list.append(item);
    }

    timeline.replaceChildren(list);
  }
}

fetch('timeline.json')
  .then((response) => {
    if (!response.ok) {
      throw new Error('failed to load timeline');
    }
    return response.json();
  })
  .then((entries) => render_timeline(Array.isArray(entries) ? entries : []))
  .catch(() => {
    if (!timeline) {
      return;
    }
    const error_state = document.createElement('p');
    error_state.className = 'pstatus';
    error_state.setAttribute('role', 'status');
    error_state.textContent = 'timeline load failed';
    timeline.replaceChildren(error_state);
  });