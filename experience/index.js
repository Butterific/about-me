const carousel = document.querySelector('[dpc]');
const stage = carousel.querySelector('[data-pstage]');
const track = carousel.querySelector('[data-work-track]');
const track_fill = track.querySelector('.work-track-fill');
const track_thumb = track.querySelector('.work-track-thumb');
const count = carousel.querySelector('[data-work-count]');
const previous_button = carousel.querySelector('[data-previous]');
const next_button = carousel.querySelector('[data-next]');
const picker_toggle = carousel.querySelector('[data-work-picker-toggle]');

// works keeps the json order (used by the picker list)
// order is a shuffled list of indexes into works (used by the carousel)
let works = [];
let order = [];
let active_index = 0;
let selector_is_open = false;
let is_scrubbing = false;
let swipe_start = null;

function el(tag, class_name, text) {
  const node = document.createElement(tag);
  if (class_name) {
    node.className = class_name;
  }
  if (text !== undefined) {
    node.textContent = text;
  }
  return node;
}

function pad(number, total) {
  return String(number).padStart(Math.max(2, String(total).length), '0');
}

function slugify(text) {
  return String(text).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
}

// Fisher-Yates shuffle of 0..length-1
function make_order(length) {
  const list = Array.from({ length }, (_, index) => index);
  for (let i = list.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [list[i], list[j]] = [list[j], list[i]];
  }
  return list;
}

// where the active work sits in the shuffled order
function current_position() {
  return order.indexOf(active_index);
}

// deep links: butterlabs.app/experience/#work-name
// returns -1 when there is no matching work
function index_from_hash() {
  let slug = '';
  try {
    slug = decodeURIComponent(location.hash.slice(1));
  } catch {
    return -1;
  }
  return works.findIndex((work) => slugify(work.title) === slug);
}

function sync_hash() {
  const slug = slugify(works[active_index].title);
  if (slug) {
    history.replaceState(null, '', `#${slug}`);
  }
}

function make_link(label, href, aria_label) {
  const link = el('a', 'work-link', label);
  link.href = href;
  link.target = '_blank';
  link.rel = 'noopener noreferrer';
  link.setAttribute('aria-label', aria_label);
  return link;
}

function update_track() {
  const total = works.length;
  const position = current_position();
  const ratio = total > 1 ? position / (total - 1) : 0;
  const percent = `${ratio * 100}%`;
  track_fill.style.width = percent;
  track_thumb.style.left = percent;
  track.setAttribute('aria-valuemax', String(total));
  track.setAttribute('aria-valuenow', String(position + 1));
  track.setAttribute('aria-valuetext', `${position + 1} of ${total}: ${works[active_index].title}`);
}

function render_work(direction = 'initial') {
  selector_is_open = false;
  stage.classList.remove('is-browsing');
  picker_toggle.setAttribute('aria-expanded', 'false');
  picker_toggle.textContent = 'Browse';

  const position = current_position();
  const work = works[active_index];
  const slide = el('article', `pslides pslides--${direction}`);
  slide.setAttribute('role', 'group');
  slide.setAttribute('aria-roledescription', 'slide');
  slide.setAttribute('aria-label', `${position + 1} of ${works.length}`);

  if (typeof work.image === 'string' && work.image.trim()) {
    const media = el('div', 'work-media');
    const image = el('img', 'work-image');
    image.src = work.image;
    image.draggable = false;
    image.decoding = 'async';
    image.alt = typeof work.imageAlt === 'string' && work.imageAlt.trim()
      ? work.imageAlt
      : `${work.title} preview`;
    image.addEventListener('error', () => {
      media.remove();
      slide.classList.remove('has-image');
    });
    media.append(image);
    slide.classList.add('has-image');
    slide.append(media);
  }

  const body = el('div', 'work-body');

  if (typeof work.status === 'string' && work.status.trim()) {
    const meta = el('div', 'work-meta');
    meta.append(el(
      'span',
      work.status.trim().toLowerCase() === 'past' ? 'work-status work-status--past' : 'work-status',
      work.status
    ));
    body.append(meta);
  }

  body.append(el('h3', '', work.title));

  if (work.description) {
    body.append(el('p', 'work-description', work.description));
  }

  if (Array.isArray(work.tags) && work.tags.length > 0) {
    const tag_list = el('ul', 'work-tags');
    for (const tag of work.tags) {
      tag_list.append(el('li', '', tag));
    }
    body.append(tag_list);
  }

  const links = el('div', 'work-links');
  if (work.url) {
    links.append(make_link('View work ↗️', work.url, `View ${work.title} work ↗️`));
  }
  if (work.githuburl) {
    links.append(make_link('GitHub ↗️', work.githuburl, `View ${work.title} on GitHub ↗️`));
  }
  if (links.childElementCount > 0) {
    body.append(links);
  }

  slide.append(body);
  stage.replaceChildren(slide);

  count.textContent = `${pad(position + 1, works.length)} / ${pad(works.length, works.length)}`;
  previous_button.disabled = works.length < 2;
  next_button.disabled = works.length < 2;
  update_track();
}

const SELECTOR_CHUNK = 40;

function work_status_key(work) {
  return typeof work.status === 'string' ? work.status.trim().toLowerCase() : '';
}

function work_matches(work, query, status) {
  if (status !== 'all' && work_status_key(work) !== status) {
    return false;
  }
  if (!query) {
    return true;
  }
  const haystack = [
    work.title,
    work.description,
    ...(Array.isArray(work.tags) ? work.tags : [])
  ].join(' ').toLowerCase();
  return query.split(/\s+/).every((term) => haystack.includes(term));
}

function render_work_selector() {
  selector_is_open = true;
  picker_toggle.setAttribute('aria-expanded', 'true');
  picker_toggle.textContent = 'Back';
  previous_button.disabled = true;
  next_button.disabled = true;

  let query = '';
  let status_filter = 'all';
  let matches = [];
  let rendered = 0;

  const panel = document.createElement('div');
  panel.className = 'work-selector-panel';

  // search + count
  const tools = document.createElement('div');
  tools.className = 'work-selector-tools';

  const search = document.createElement('input');
  search.type = 'search';
  search.className = 'work-search';
  search.placeholder = 'Search works';
  search.autocomplete = 'off';
  search.spellcheck = false;
  search.setAttribute('aria-label', 'Search works');
  search.setAttribute('aria-controls', 'work-picker');

  const result_count = document.createElement('span');
  result_count.className = 'work-result-count';
  result_count.setAttribute('aria-live', 'polite');

  tools.append(search, result_count);
  panel.append(tools);

  // status filters, only when there is more than one status
  const statuses = new Map();
  for (const work of works) {
    const key = work_status_key(work);
    if (key && !statuses.has(key)) {
      statuses.set(key, work.status.trim());
    }
  }

  const filter_buttons = [];
  if (statuses.size > 1) {
    const filters = document.createElement('div');
    filters.className = 'work-filters';
    filters.setAttribute('role', 'group');
    filters.setAttribute('aria-label', 'Filter by status');

    for (const [key, label] of [['all', 'All'], ...statuses]) {
      const chip = document.createElement('button');
      chip.type = 'button';
      chip.className = 'work-filter';
      chip.textContent = label;
      chip.setAttribute('aria-pressed', String(key === status_filter));
      chip.addEventListener('click', () => {
        status_filter = key;
        for (const other of filter_buttons) {
          other.button.setAttribute('aria-pressed', String(other.key === key));
        }
        refresh();
      });
      filter_buttons.push({ key, button: chip });
      filters.append(chip);
    }
    panel.append(filters);
  }

  // list (always in json order)
  const list = document.createElement('div');
  list.className = 'work-list';
  list.id = 'work-picker';
  list.setAttribute('role', 'group');
  list.setAttribute('aria-label', 'Choose a work');
  panel.append(list);

  function make_row(work, index) {
    const row = document.createElement('button');
    row.type = 'button';
    row.className = 'work-row';
    row.setAttribute('aria-current', String(index === active_index));
    row.setAttribute('aria-label', `Show ${work.title}`);

    const title = document.createElement('span');
    title.className = 'work-row-title';
    title.textContent = work.title;
    row.append(title);

    if (typeof work.status === 'string' && work.status.trim()) {
      const status = document.createElement('span');
      status.className = work_status_key(work) === 'past'
        ? 'work-row-status work-row-status--past'
        : 'work-row-status';
      status.textContent = work.status;
      row.append(status);
    }

    row.addEventListener('click', () => move_to(index));
    return row;
  }

  // render in chunks so the list stays fast with hundreds of works
  function render_more() {
    const next = matches.slice(rendered, rendered + SELECTOR_CHUNK);
    list.append(...next.map(({ work, index }) => make_row(work, index)));
    rendered += next.length;
  }

  function refresh() {
    matches = [];
    for (const [index, work] of works.entries()) {
      if (work_matches(work, query, status_filter)) {
        matches.push({ work, index });
      }
    }

    rendered = 0;
    list.replaceChildren();
    list.scrollTop = 0;

    if (matches.length === 0) {
      const empty = document.createElement('p');
      empty.className = 'work-empty';
      empty.textContent = 'No works found.';
      list.append(empty);
    } else {
      render_more();
    }

    result_count.textContent = matches.length === works.length
      ? `${works.length} works`
      : `${matches.length} of ${works.length}`;
  }

  list.addEventListener('scroll', () => {
    if (rendered < matches.length && list.scrollTop + list.clientHeight >= list.scrollHeight - 80) {
      render_more();
    }
  });

  search.addEventListener('input', () => {
    query = search.value.trim().toLowerCase();
    refresh();
  });

  // keyboard: search -> list -> search, Escape goes back
  search.addEventListener('keydown', (event) => {
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      list.querySelector('.work-row')?.focus();
    } else if (event.key === 'Enter') {
      list.querySelector('.work-row')?.click();
    }
  });

  list.addEventListener('keydown', (event) => {
    const row = event.target.closest('.work-row');
    if (!row) {
      return;
    }

    if (event.key === 'ArrowDown') {
      event.preventDefault();
      if (!row.nextElementSibling && rendered < matches.length) {
        render_more();
      }
      row.nextElementSibling?.focus();
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      if (row.previousElementSibling) {
        row.previousElementSibling.focus();
      } else {
        search.focus();
      }
    }
  });

  panel.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') {
      render_work();
      picker_toggle.focus();
    }
  });

  stage.classList.add('is-browsing');
  stage.replaceChildren(panel);
  refresh();

  // make sure the current work is rendered, then scroll it into view
  const position = matches.findIndex(({ index }) => index === active_index);
  while (position >= rendered && rendered < matches.length && rendered < 200) {
    render_more();
  }
  const current = list.querySelector('[aria-current="true"]');
  if (current) {
    list.scrollTop = Math.max(0, current.offsetTop - 8);
  }

  if (window.matchMedia('(hover: hover)').matches) {
    search.focus({ preventScroll: true });
  }
}

// jump to a work by its json index
function move_to(index, direction) {
  const target = (index + works.length) % works.length;
  const heading = direction || (order.indexOf(target) > current_position() ? 'up' : 'down');
  active_index = target;
  render_work(heading);
  sync_hash();
}

// move through the shuffled order
function step(delta) {
  const position = (current_position() + delta + works.length) % works.length;
  move_to(order[position], delta > 0 ? 'up' : 'down');
}

// jump to a spot in the shuffled order
function move_to_position(position, direction) {
  const clamped = Math.min(works.length - 1, Math.max(0, position));
  move_to(order[clamped], direction);
}

function show_status(message) {
  const status = el('p', 'pstatus', message);
  status.setAttribute('role', 'status');
  stage.classList.remove('is-browsing');
  stage.replaceChildren(status);
  count.textContent = '00 / 00';
  previous_button.disabled = true;
  next_button.disabled = true;
  picker_toggle.disabled = true;
  track.hidden = true;
}

// buttons
picker_toggle.addEventListener('click', () => {
  if (selector_is_open) {
    render_work();
  } else {
    render_work_selector();
  }
});

previous_button.addEventListener('click', () => step(-1));
next_button.addEventListener('click', () => step(1));

// position slider: click or drag to jump anywhere
function position_from_pointer(event) {
  const rail = track.firstElementChild.getBoundingClientRect();
  const ratio = rail.width > 0
    ? Math.min(1, Math.max(0, (event.clientX - rail.left) / rail.width))
    : 0;
  return Math.round(ratio * (works.length - 1));
}

function scrub(event) {
  const target = position_from_pointer(event);
  if (target !== current_position()) {
    move_to_position(target, 'initial');
  }
}

track.addEventListener('pointerdown', (event) => {
  if (works.length < 2) {
    return;
  }
  is_scrubbing = true;
  track.setPointerCapture?.(event.pointerId);
  scrub(event);
});

track.addEventListener('pointermove', (event) => {
  if (is_scrubbing) {
    scrub(event);
  }
});

for (const type of ['pointerup', 'pointercancel']) {
  track.addEventListener(type, () => {
    is_scrubbing = false;
  });
}

// swipe on touch screens
stage.addEventListener('pointerdown', (event) => {
  if (event.pointerType === 'touch' && !selector_is_open) {
    swipe_start = { x: event.clientX, y: event.clientY };
  }
});

stage.addEventListener('pointerup', (event) => {
  if (!swipe_start) {
    return;
  }
  const dx = event.clientX - swipe_start.x;
  const dy = event.clientY - swipe_start.y;
  swipe_start = null;
  if (works.length > 1 && Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy) * 1.5) {
    step(dx < 0 ? 1 : -1);
  }
});

stage.addEventListener('pointercancel', () => {
  swipe_start = null;
});

// keyboard
carousel.addEventListener('keydown', (event) => {
  if (selector_is_open || works.length < 2 || event.target.matches('input')) {
    return;
  }

  const on_track = event.target === track;
  let handled = true;

  if (event.key === 'ArrowLeft') {
    step(-1);
  } else if (event.key === 'ArrowRight') {
    step(1);
  } else if (on_track && event.key === 'Home') {
    move_to_position(0, 'down');
  } else if (on_track && event.key === 'End') {
    move_to_position(works.length - 1, 'up');
  } else if (on_track && event.key === 'PageUp') {
    move_to_position(current_position() - 10, 'down');
  } else if (on_track && event.key === 'PageDown') {
    move_to_position(current_position() + 10, 'up');
  } else {
    handled = false;
  }

  if (handled) {
    event.preventDefault();
  }
});

window.addEventListener('hashchange', () => {
  if (works.length === 0 || !location.hash) {
    return;
  }
  const target = index_from_hash();
  if (target !== -1 && target !== active_index) {
    move_to(target);
  }
});

fetch('work.json')
  .then((response) => {
    if (!response.ok) {
      throw new Error('failed to load work.json');
    }
    return response.json();
  })
  .then((data) => {
    works = data.filter((work) => work && typeof work.title === 'string');

    if (works.length === 0) {
      show_status('No works are available yet.');
      return;
    }

    order = make_order(works.length);

    picker_toggle.disabled = false;
    track.hidden = works.length < 2;

    const from_hash = index_from_hash();
    active_index = from_hash === -1 ? order[0] : from_hash;
    render_work();
  })
  .catch(() => show_status('an error occured while trying to load works'));