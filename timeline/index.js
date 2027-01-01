const page_shell = document.querySelector('.pshell');
const finish_page_entry = () => document.documentElement.classList.remove('page-entering');

page_shell.addEventListener('animationend', (event) => {
  if (event.target === page_shell && event.animationName === 'content-enter') {
    finish_page_entry();
  }
});
window.setTimeout(finish_page_entry, 800);

const timeline_list = document.querySelector('#timeline-list');
const timeline_status = document.querySelector('#timeline-status');
const date_pattern = /^\d{4}-(0[1-9]|1[0-2])(?:-(0[1-9]|[12]\d|3[01]))?$/;

function is_valid_date(value) {
  if (typeof value !== 'string' || !date_pattern.test(value)) {
    return false;
  }

  const parsed = new Date(`${value.length === 7 ? `${value}-01` : value}T00:00:00Z`);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, value.length) === value;
}

function format_date(value) {
  const date = new Date(`${value.length === 7 ? `${value}-01` : value}T00:00:00Z`);
  const options = {
    month: 'short',
    timeZone: 'UTC',
    year: 'numeric',
  };

  if (value.length === 10) {
    options.day = 'numeric';
  }

  return new Intl.DateTimeFormat('en', options).format(date);
}

function date_boundary(value, is_end = false) {
  if (value.length === 10) {
    return value;
  }

  if (!is_end) {
    return `${value}-01`;
  }

  const [year, month] = value.split('-').map(Number);
  const last_day = new Date(Date.UTC(year, month, 0)).getUTCDate();
  return `${value}-${String(last_day).padStart(2, '0')}`;
}

function entry_start_date(entry) {
  return entry.startDate || entry.date;
}

function is_valid_entry(entry) {
  const has_single_date = typeof entry?.date === 'string';
  const has_date_range = entry?.startDate !== undefined || entry?.endDate !== undefined;

  if (
    !entry
    || typeof entry !== 'object'
    || has_single_date === has_date_range
    || typeof entry.title !== 'string'
    || !entry.title.trim()
    || typeof entry.description !== 'string'
    || !entry.description.trim()
  ) {
    return false;
  }

  if (has_single_date && !is_valid_date(entry.date)) {
    return false;
  }

  if (has_date_range) {
    const end_is_present = typeof entry.endDate === 'string'
      && entry.endDate.toLowerCase() === 'present';

    if (
      !is_valid_date(entry.startDate)
      || (end_is_present ? false : !is_valid_date(entry.endDate))
      || (!end_is_present
        && date_boundary(entry.startDate) > date_boundary(entry.endDate, true))
    ) {
      return false;
    }
  }

  if (
    entry.category !== undefined
    && typeof entry.category !== 'string'
  ) {
    return false;
  }

  if (
    entry.categories !== undefined
    && (!Array.isArray(entry.categories)
      || !entry.categories.every((category) => (
        typeof category === 'string' && category.trim()
      )))
  ) {
    return false;
  }

  if (entry.url !== undefined) {
    if (typeof entry.url !== 'string') {
      return false;
    }

    try {
      const url = new URL(entry.url);
      if (!['http:', 'https:'].includes(url.protocol)) {
        return false;
      }
    } catch {
      return false;
    }
  }

  return true;
}

function render_entry(entry) {
  const item = document.createElement('li');
  item.className = 'timeline-item';

  const card = document.createElement('article');
  card.className = 'timeline-card';

  const date_label = document.createElement('p');
  date_label.className = 'timeline-date';

  const start_date = entry_start_date(entry);
  const start_time = document.createElement('time');
  start_time.dateTime = start_date;
  start_time.textContent = format_date(start_date);
  date_label.append(start_time);

  if (entry.startDate) {
    date_label.append(' to ');

    if (entry.endDate.toLowerCase() === 'present') {
      date_label.append('Present');
    } else {
      const end_time = document.createElement('time');
      end_time.dateTime = entry.endDate;
      end_time.textContent = format_date(entry.endDate);
      date_label.append(end_time);
    }
  }

  card.append(date_label);

  const title = document.createElement('h3');
  title.textContent = entry.title;
  card.append(title);

  const categories = entry.categories
    || (entry.category ? [entry.category] : []);

  if (categories.length > 0) {
    const category_list = document.createElement('div');
    category_list.className = 'timeline-categories';

    for (const value of categories) {
      const category = document.createElement('span');
      category.className = 'timeline-category';
      category.textContent = value.trim();
      category_list.append(category);
    }

    card.append(category_list);
  }

  const description = document.createElement('p');
  description.className = 'timeline-description';
  description.textContent = entry.description;
  card.append(description);

  if (entry.url) {
    const link = document.createElement('a');
    link.className = 'timeline-link';
    link.href = entry.url;
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    link.textContent = 'Learn more';
    card.append(link);
  }

  item.append(card);
  return item;
}

fetch('timeline.json')
  .then((response) => {
    if (!response.ok) {
      throw new Error(`Failed to load timeline.json (${response.status})`);
    }
    return response.json();
  })
  .then((entries) => {
    if (!Array.isArray(entries) || !entries.every(is_valid_entry)) {
      throw new Error('timeline.json must be an array of valid timeline entries');
    }

    if (entries.length === 0) {
      timeline_status.textContent = 'Add entries to timeline.json to start building your timeline.';
      return;
    }

    const sorted_entries = [...entries].sort((first, second) => (
      date_boundary(entry_start_date(second)).localeCompare(date_boundary(entry_start_date(first)))
    ));
    timeline_list.replaceChildren(...sorted_entries.map(render_entry));
    timeline_list.hidden = false;
    timeline_status.hidden = true;
  })
  .catch((error) => {
    console.error(error);
    timeline_status.textContent = 'Could not load the timeline. Check timeline.json and try again.';
  });
