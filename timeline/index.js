const page_shell = document.querySelector('.pshell');
const finish_page_entry = () => document.documentElement.classList.remove('page-entering');

page_shell.addEventListener('animationend', (event) => {
  if (event.target === page_shell && event.animationName === 'content-enter') {
    finish_page_entry();
  }
});
window.setTimeout(finish_page_entry, 800);

const timeline_status = document.querySelector('#timeline-status');
const timeline_stage = document.querySelector('#timeline-stage');
const timeline_toolbar = document.querySelector('#timeline-toolbar');
const filter_dropdown = document.querySelector('#filter-dropdown');
const filter_trigger = document.querySelector('#filter-trigger');
const filter_trigger_value = document.querySelector('#filter-trigger-value');
const filter_menu = document.querySelector('#filter-menu');
const timeline_stats = document.querySelector('#timeline-stats');
const timeline_nodes = document.querySelector('#timeline-nodes');
const milestone_index_list = document.querySelector('#milestone-index-list');
const timeline_rail_line = document.querySelector('.timeline-rail-line');
const timeline_rail_progress = document.querySelector('#timeline-rail-progress');
const spotlight_container = document.querySelector('#spotlight-container');
const milestone_counter = document.querySelector('#milestone-counter');
const sort_toggle = document.querySelector('#sort-toggle');
const sort_label = document.querySelector('#sort-label');
const prev_btn = document.querySelector('#prev-btn');
const next_btn = document.querySelector('#next-btn');

const date_pattern = /^\d{4}-(0[1-9]|1[0-2])(?:-(0[1-9]|[12]\d|3[01]))?$/;

let all_entries = [];
let visible_entries = [];
let active_index = 0;
let active_category = 'All';
let sort_descending = true;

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

function entry_sort_end_date(entry) {
  if (is_ongoing(entry)) {
    return '9999-12-31';
  }
  return date_boundary(entry.endDate || entry.date, true);
}

function entry_categories(entry) {
  if (Array.isArray(entry.categories)) {
    return entry.categories.map((c) => c.trim()).filter(Boolean);
  }
  if (typeof entry.category === 'string' && entry.category.trim()) {
    return [entry.category.trim()];
  }
  return [];
}

function is_ongoing(entry) {
  return typeof entry.endDate === 'string' && entry.endDate.toLowerCase() === 'present';
}

function format_duration(start_str, end_str) {
  const start = new Date(`${date_boundary(start_str)}T00:00:00Z`);
  const end = end_str.toLowerCase() === 'present'
    ? new Date()
    : new Date(`${date_boundary(end_str, true)}T00:00:00Z`);

  let months = (end.getUTCFullYear() - start.getUTCFullYear()) * 12
    + (end.getUTCMonth() - start.getUTCMonth()) + 1;

  if (months < 1) {
    months = 1;
  }

  const years = Math.floor(months / 12);
  const rem_months = months % 12;

  if (years > 0 && rem_months > 0) {
    return `${years} yr${years > 1 ? 's' : ''} ${rem_months} mo${rem_months > 1 ? 's' : ''}`;
  }
  if (years > 0) {
    return `${years} yr${years > 1 ? 's' : ''}`;
  }
  return `${rem_months} mo${rem_months > 1 ? 's' : ''}`;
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

function create_external_arrow_svg() {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('width', '13');
  svg.setAttribute('height', '13');
  svg.setAttribute('viewBox', '0 0 16 16');
  svg.setAttribute('fill', 'none');
  svg.setAttribute('aria-hidden', 'true');

  const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
  path.setAttribute('d', 'M5 11L11 5M11 5H6M11 5V10');
  path.setAttribute('stroke', 'currentColor');
  path.setAttribute('stroke-width', '1.75');
  path.setAttribute('stroke-linecap', 'round');
  path.setAttribute('stroke-linejoin', 'round');

  svg.append(path);
  return svg;
}

function render_stats(entries) {
  const years = entries.map((e) => Number(entry_start_date(e).slice(0, 4)));
  const min_year = Math.min(...years);
  const max_year = Math.max(
    ...entries.map((e) => (
      is_ongoing(e)
        ? new Date().getFullYear()
        : Number((e.endDate || e.date).slice(0, 4))
    ))
  );
  const ongoing_count = entries.filter(is_ongoing).length;

  const chips = [];

  const total_chip = document.createElement('span');
  total_chip.className = 'stat-chip';
  total_chip.innerHTML = `<strong>${entries.length}</strong> milestone${entries.length === 1 ? '' : 's'}`;
  chips.push(total_chip);

  const span_chip = document.createElement('span');
  span_chip.className = 'stat-chip';
  span_chip.innerHTML = min_year === max_year
    ? `<strong>${min_year}</strong>`
    : `<strong>${min_year} – ${max_year}</strong>`;
  chips.push(span_chip);

  if (ongoing_count > 0) {
    const live_chip = document.createElement('span');
    live_chip.className = 'stat-chip stat-chip--live';
    live_chip.innerHTML = `<strong>${ongoing_count}</strong> active`;
    chips.push(live_chip);
  }

  timeline_stats.replaceChildren(...chips);
  timeline_stats.hidden = false;
}

function set_filter_menu_open(open) {
  filter_trigger.setAttribute('aria-expanded', String(open));
  filter_menu.hidden = !open;
}

filter_trigger.addEventListener('click', () => {
  const is_open = filter_trigger.getAttribute('aria-expanded') === 'true';
  set_filter_menu_open(!is_open);
});

document.addEventListener('click', (event) => {
  if (!filter_dropdown.contains(event.target)) {
    set_filter_menu_open(false);
  }
});

document.addEventListener('keydown', (event) => {
  if (event.key === 'Escape' && filter_trigger.getAttribute('aria-expanded') === 'true') {
    set_filter_menu_open(false);
    filter_trigger.focus();
  }
});

function render_filters(entries) {
  const counts = new Map();
  for (const entry of entries) {
    for (const cat of entry_categories(entry)) {
      counts.set(cat, (counts.get(cat) || 0) + 1);
    }
  }

  if (counts.size === 0) {
    filter_dropdown.hidden = true;
    return;
  }

  const options = [];

  const make_option = (label, count) => {
    const li = document.createElement('li');
    li.setAttribute('role', 'presentation');

    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'filter-option';
    btn.setAttribute('role', 'option');
    btn.setAttribute('aria-selected', String(active_category === label));

    const text = document.createElement('span');
    text.textContent = label;
    btn.append(text);

    const badge = document.createElement('span');
    badge.className = 'filter-count';
    badge.textContent = String(count);
    btn.append(badge);

    btn.addEventListener('click', () => {
      set_filter_menu_open(false);
      if (active_category === label) {
        return;
      }
      active_category = label;
      active_index = 0;
      filter_trigger_value.textContent = label === 'All' ? `All (${count})` : `${label} (${count})`;
      for (const sibling of filter_menu.querySelectorAll('.filter-option')) {
        sibling.setAttribute('aria-selected', String(sibling.firstChild.textContent === label));
      }
      render_timeline();
    });

    li.append(btn);
    return li;
  };

  filter_trigger_value.textContent = `All (${entries.length})`;
  options.push(make_option('All', entries.length));
  for (const [cat, count] of [...counts.entries()].sort((a, b) => a[0].localeCompare(b[0]))) {
    options.push(make_option(cat, count));
  }

  filter_menu.replaceChildren(...options);
}

function render_spotlight(entry) {
  const card = document.createElement('article');
  card.className = 'spotlight-card';

  const watermark = document.createElement('span');
  watermark.className = 'spotlight-watermark';
  watermark.setAttribute('aria-hidden', 'true');
  watermark.textContent = String(active_index + 1).padStart(2, '0');
  card.append(watermark);

  const start_date = entry_start_date(entry);
  const ongoing = is_ongoing(entry);
  const duration_text = entry.startDate ? format_duration(entry.startDate, entry.endDate) : null;

  const meta = document.createElement('div');
  meta.className = 'spotlight-meta';

  const date_group = document.createElement('div');
  date_group.className = 'spotlight-date-group';

  const date_label = document.createElement('p');
  date_label.className = 'spotlight-date';

  if (entry.startDate) {
    if (ongoing) {
      date_label.append('Present');
    } else {
      const end_time = document.createElement('time');
      end_time.dateTime = entry.endDate;
      end_time.textContent = format_date(entry.endDate);
      date_label.append(end_time);
    }
    date_label.append(' – ');
  }

  const start_time = document.createElement('time');
  start_time.dateTime = start_date;
  start_time.textContent = format_date(start_date);
  date_label.append(start_time);

  date_group.append(date_label);

  if (duration_text) {
    const dur = document.createElement('span');
    dur.className = 'timeline-duration';
    dur.textContent = duration_text;
    date_group.append(dur);
  }

  meta.append(date_group);

  if (ongoing) {
    const live_badge = document.createElement('span');
    live_badge.className = 'timeline-badge-live';
    live_badge.textContent = 'Ongoing';
    meta.append(live_badge);
  }

  card.append(meta);

  const title = document.createElement('h3');
  title.textContent = entry.title;
  card.append(title);

  const description = document.createElement('p');
  description.className = 'timeline-description';
  description.textContent = entry.description;
  card.append(description);

  const categories = entry_categories(entry);
  if (categories.length > 0 || entry.url) {
    const footer = document.createElement('div');
    footer.className = 'timeline-card-footer';

    const category_list = document.createElement('div');
    category_list.className = 'timeline-categories';

    for (const value of categories) {
      const category = document.createElement('span');
      category.className = 'timeline-category';
      category.textContent = value;
      category_list.append(category);
    }

    footer.append(category_list);

    if (entry.url) {
      const link = document.createElement('a');
      link.className = 'timeline-link';
      link.href = entry.url;
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
      link.textContent = 'Learn more';
      link.append(create_external_arrow_svg());
      footer.append(link);
    }

    card.append(footer);
  }

  spotlight_container.replaceChildren(card);
}

function update_rail_progress() {
  const dots = timeline_nodes.querySelectorAll('.timeline-node-dot');
  const first_dot = dots[0];
  const last_dot = dots[dots.length - 1];
  const active_dot = dots[active_index];
  const track = document.querySelector('#timeline-rail-track');

  if (!first_dot || !last_dot || !active_dot || !timeline_rail_line || !track) {
    return;
  }

  const track_rect = track.getBoundingClientRect();
  const first_rect = first_dot.getBoundingClientRect();
  const last_rect = last_dot.getBoundingClientRect();
  const active_rect = active_dot.getBoundingClientRect();

  const start_x = first_rect.left + first_rect.width / 2 - track_rect.left;
  const end_x = last_rect.left + last_rect.width / 2 - track_rect.left;
  const active_x = active_rect.left + active_rect.width / 2 - track_rect.left;
  const total_width = Math.max(end_x - start_x, 0);

  timeline_rail_line.style.left = `${start_x.toFixed(1)}px`;
  timeline_rail_line.style.right = 'auto';
  timeline_rail_line.style.width = `${total_width.toFixed(1)}px`;

  if (total_width <= 0) {
    timeline_rail_progress.style.width = '0%';
    return;
  }

  const pct = Math.min(Math.max(((active_x - start_x) / total_width) * 100, 0), 100);
  timeline_rail_progress.style.width = `${pct.toFixed(1)}%`;
}

function select_milestone(index, scroll_into_view = true) {
  if (visible_entries.length === 0) {
    return;
  }

  active_index = Math.min(Math.max(index, 0), visible_entries.length - 1);

  const buttons = timeline_nodes.querySelectorAll('.timeline-node-btn');
  buttons.forEach((btn, i) => {
    const selected = i === active_index;
    btn.setAttribute('aria-selected', String(selected));
    if (selected && scroll_into_view) {
      btn.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' });
    }
  });

  if (milestone_index_list) {
    const index_btns = milestone_index_list.querySelectorAll('.index-row-btn');
    index_btns.forEach((btn, i) => {
      const selected = i === active_index;
      btn.setAttribute('aria-selected', String(selected));
      if (selected && scroll_into_view) {
        btn.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      }
    });
  }

  render_spotlight(visible_entries[active_index]);
  milestone_counter.textContent = `${active_index + 1} / ${visible_entries.length}`;
  prev_btn.disabled = active_index === 0;
  next_btn.disabled = active_index === visible_entries.length - 1;

  window.requestAnimationFrame(update_rail_progress);
}

function render_nodes() {
  const items = visible_entries.map((entry, index) => {
    const li = document.createElement('li');
    li.className = 'timeline-node-item';
    li.setAttribute('role', 'presentation');

    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'timeline-node-btn';
    btn.setAttribute('role', 'tab');
    btn.setAttribute('aria-selected', String(index === active_index));

    const date_el = document.createElement('span');
    date_el.className = 'timeline-node-date';
    date_el.textContent = entry.startDate
      ? `${is_ongoing(entry) ? 'Present' : format_date(entry.endDate)} – ${format_date(entry.startDate)}`
      : format_date(entry.date);
    btn.append(date_el);

    const dot = document.createElement('span');
    dot.className = is_ongoing(entry)
      ? 'timeline-node-dot timeline-node-dot--ongoing'
      : 'timeline-node-dot';
    dot.setAttribute('aria-hidden', 'true');
    btn.append(dot);

    const title_el = document.createElement('span');
    title_el.className = 'timeline-node-title';
    title_el.textContent = entry.title;
    btn.append(title_el);

    btn.addEventListener('click', () => select_milestone(index));
    li.append(btn);
    return li;
  });

  timeline_nodes.replaceChildren(...items);

  if (milestone_index_list) {
    const index_items = visible_entries.map((entry, index) => {
      const li = document.createElement('li');
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'index-row-btn';
      btn.setAttribute('aria-selected', String(index === active_index));

      const dot = document.createElement('span');
      dot.className = is_ongoing(entry)
        ? 'index-row-dot index-row-dot--ongoing'
        : 'index-row-dot';
      dot.setAttribute('aria-hidden', 'true');
      btn.append(dot);

      const body = document.createElement('span');
      body.className = 'index-row-body';

      const title_el = document.createElement('span');
      title_el.className = 'index-row-title';
      title_el.textContent = entry.title;
      body.append(title_el);

      const date_el = document.createElement('span');
      date_el.className = 'index-row-date';
      date_el.textContent = entry.startDate
        ? `${is_ongoing(entry) ? 'Present' : format_date(entry.endDate)} – ${format_date(entry.startDate)}`
        : format_date(entry.date);
      body.append(date_el);

      btn.append(body);
      btn.addEventListener('click', () => select_milestone(index));
      li.append(btn);
      return li;
    });

    milestone_index_list.replaceChildren(...index_items);
  }
}

function render_timeline() {
  const filtered = active_category === 'All'
    ? all_entries
    : all_entries.filter((entry) => entry_categories(entry).includes(active_category));

  visible_entries = [...filtered].sort((first, second) => {
    const end_cmp = entry_sort_end_date(second).localeCompare(entry_sort_end_date(first));
    const cmp = end_cmp !== 0
      ? end_cmp
      : date_boundary(entry_start_date(second)).localeCompare(date_boundary(entry_start_date(first)));
    return sort_descending ? cmp : -cmp;
  });

  if (visible_entries.length === 0) {
    timeline_stage.hidden = true;
    timeline_status.textContent = `No milestones found in "${active_category}".`;
    timeline_status.hidden = false;
    milestone_counter.textContent = '0 / 0';
    return;
  }

  timeline_stage.hidden = false;
  timeline_status.hidden = true;
  render_nodes();
  select_milestone(Math.min(active_index, visible_entries.length - 1), false);
}

prev_btn.addEventListener('click', () => select_milestone(active_index - 1));
next_btn.addEventListener('click', () => select_milestone(active_index + 1));

window.addEventListener('keydown', (event) => {
  if (timeline_stage.hidden) {
    return;
  }
  if (event.key === 'ArrowLeft') {
    event.preventDefault();
    select_milestone(active_index - 1);
  } else if (event.key === 'ArrowRight') {
    event.preventDefault();
    select_milestone(active_index + 1);
  }
});

window.addEventListener('resize', () => {
  window.requestAnimationFrame(update_rail_progress);
});

sort_toggle.addEventListener('click', () => {
  sort_descending = !sort_descending;
  sort_toggle.setAttribute('aria-pressed', String(!sort_descending));
  sort_label.textContent = sort_descending ? 'Newest first' : 'Oldest first';
  active_index = 0;
  render_timeline();
});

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

    all_entries = entries;
    render_stats(all_entries);
    render_filters(all_entries);
    timeline_toolbar.hidden = false;
    render_timeline();
  })
  .catch((error) => {
    console.error(error);
    timeline_status.textContent = 'Could not load the timeline. Check timeline.json and try again.';
  });
