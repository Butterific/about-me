const carousel = document.querySelector('[dpc]');
const stage = carousel.querySelector('[data-pstage]');
const track = carousel.querySelector('[data-project-track]');
const track_fill = track.querySelector('.project-track-fill');
const track_thumb = track.querySelector('.project-track-thumb');
const count = carousel.querySelector('[data-project-count]');
const previous_button = carousel.querySelector('[data-previous]');
const next_button = carousel.querySelector('[data-next]');
const picker_toggle = carousel.querySelector('[data-project-picker-toggle]');
const skills_toggle = document.querySelector('[data-skills-toggle]');
const skills_section = document.querySelector('#skills-section');
const about_toggle = document.querySelector('[data-about-toggle]');
const about_section = document.querySelector('#about-section');

let projects = [];
let active_index = 0;
let selector_is_open = false;
let is_scrubbing = false;
let swipe_start = null;

function update_projects_visibility() {
  const section_is_open = !skills_section.hidden || !about_section.hidden;
  carousel.hidden = section_is_open;
}

function close_section(section, toggle, label) {
  section.classList.remove('is-visible');
  section.hidden = true;
  toggle.setAttribute('aria-expanded', 'false');
  toggle.setAttribute('aria-label', `Show ${label}`);
}

// skills button
skills_toggle.addEventListener('click', () => {
  const is_open = skills_section.hidden;

  if (is_open) {
    if (!about_section.hidden) {
      close_section(about_section, about_toggle, 'about');
    }
    skills_section.hidden = false;
    requestAnimationFrame(() => skills_section.classList.add('is-visible'));
    update_projects_visibility();
  } else {
    skills_section.classList.remove('is-visible');
    skills_section.addEventListener('transitionend', () => {
      if (!skills_section.classList.contains('is-visible')) {
        skills_section.hidden = true;
        update_projects_visibility();
      }
    }, { once: true });
  }

  skills_toggle.setAttribute('aria-expanded', String(is_open));
  skills_toggle.setAttribute('aria-label', is_open ? 'Hide skills' : 'Show skills');
});
// about section
about_toggle.addEventListener('click', () => {
  const is_open = about_section.hidden;

  if (is_open) {
    if (!skills_section.hidden) {
      close_section(skills_section, skills_toggle, 'skills');
    }
    about_section.hidden = false;
    requestAnimationFrame(() => about_section.classList.add('is-visible'));
    update_projects_visibility();
  } else {
    about_section.classList.remove('is-visible');
    about_section.addEventListener('transitionend', () => {
      if (!about_section.classList.contains('is-visible')) {
        about_section.hidden = true;
        update_projects_visibility();
      }
    }, { once: true });
  }

  about_toggle.setAttribute('aria-expanded', String(is_open));
  about_toggle.setAttribute('aria-label', is_open ? 'Hide about' : 'Show about');
});

function update_track() {
  const total = projects.length;
  const ratio = total > 1 ? active_index / (total - 1) : 0;
  const percent = `${ratio * 100}%`;
  track_fill.style.width = percent;
  track_thumb.style.left = percent;
  track.setAttribute('aria-valuemax', String(total));
  track.setAttribute('aria-valuenow', String(active_index + 1));
  track.setAttribute('aria-valuetext', `${active_index + 1} of ${total}: ${projects[active_index].title}`);
}

function render_project(direction = 'initial') {
  selector_is_open = false;
  picker_toggle.setAttribute('aria-expanded', 'false');
  picker_toggle.textContent = 'Choose';

  const project = projects[active_index];
  const slide = document.createElement('article');
  slide.className = 'pslides';
  slide.classList.add(`pslides--${direction}`);
  slide.setAttribute('role', 'group');
  slide.setAttribute('aria-roledescription', 'slide');
  slide.setAttribute('aria-label', `${active_index + 1} of ${projects.length}`);

  const index = document.createElement('p');
  index.className = 'project-index';
  index.textContent = `project #${String(active_index + 1).padStart(2, '0')}`;

  const project_meta = document.createElement('div');
  project_meta.className = 'project-meta';
  project_meta.append(index);

  if (typeof project.status === 'string' && project.status.trim()) {
    const status = document.createElement('span');
    status.className = 'project-status';
    status.textContent = project.status;
    project_meta.append(status);
  }

  if (typeof project.image === 'string' && project.image.trim()) {
    const image = document.createElement('img');
    image.className = 'project-image';
    image.src = project.image;
    image.draggable = false;
    image.alt = typeof project.imageAlt === 'string' && project.imageAlt.trim()
      ? project.imageAlt
      : `${project.title} preview`;
    image.decoding = 'async';
    slide.classList.add('has-image');
    slide.append(image);
  }

  const title = document.createElement('h3');
  title.textContent = project.title;
  slide.append(project_meta, title);

  if (project.description) {
    const description = document.createElement('p');
    description.className = 'project-description';
    description.textContent = project.description;
    slide.append(description);
  }

  if (Array.isArray(project.tags) && project.tags.length > 0) {
    const tag_list = document.createElement('ul');
    tag_list.className = 'project-tags';
    for (const tag of project.tags) {
      const item = document.createElement('li');
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'project-tag';
      button.textContent = tag;
      button.setAttribute('aria-label', `Filter projects by ${tag}`);
      button.addEventListener('click', () => render_project_selector(tag));
      item.append(button);
      tag_list.append(item);
    }
    slide.append(tag_list);
  }

  const project_links = document.createElement('div');
  project_links.className = 'project-links';

  if (project.url) {
    const link = document.createElement('a');
    link.className = 'project-link';
    link.href = project.url;
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    link.textContent = 'View project ↗️';
    link.setAttribute('aria-label', `View project ↗️: ${project.title}`);
    project_links.append(link);
  }

  if (project.githuburl) {
    const link = document.createElement('a');
    link.className = 'project-link';
    link.href = project.githuburl;
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    link.textContent = 'View on GitHub ↗️';
    link.setAttribute('aria-label', `View on GitHub ↗️: ${project.title}`);
    project_links.append(link);
  }

  if (project_links.childElementCount > 0) {
    slide.append(project_links);
  }

  stage.replaceChildren(slide);
  count.textContent = `${String(active_index + 1).padStart(2, '0')} / ${String(projects.length).padStart(2, '0')}`;
  previous_button.disabled = projects.length < 2;
  next_button.disabled = projects.length < 2;

  update_track();
}

const SELECTOR_CHUNK = 40;

function project_status_key(project) {
  return typeof project.status === 'string' ? project.status.trim().toLowerCase() : '';
}

function project_matches(project, query, status) {
  if (status !== 'all' && project_status_key(project) !== status) {
    return false;
  }
  if (!query) {
    return true;
  }
  const haystack = [
    project.title,
    project.description,
    ...(Array.isArray(project.tags) ? project.tags : [])
  ].join(' ').toLowerCase();
  return query.split(/\s+/).every((term) => haystack.includes(term));
}

function render_project_selector(initial_query = '') {
  selector_is_open = true;
  picker_toggle.setAttribute('aria-expanded', 'true');
  picker_toggle.textContent = 'Back';
  previous_button.disabled = true;
  next_button.disabled = true;

  const initial_search = typeof initial_query === 'string' ? initial_query.trim() : '';
  let query = initial_search.toLowerCase();
  let status_filter = 'all';
  let matches = [];
  let rendered = 0;

  const panel = document.createElement('div');
  panel.className = 'project-selector-panel';

  // search + count
  const tools = document.createElement('div');
  tools.className = 'project-selector-tools';

  const search = document.createElement('input');
  search.type = 'search';
  search.className = 'project-search';
  search.placeholder = 'Search projects';
  search.value = initial_search;
  search.autocomplete = 'off';
  search.spellcheck = false;
  search.setAttribute('aria-label', 'Search projects');
  search.setAttribute('aria-controls', 'project-picker');

  const result_count = document.createElement('span');
  result_count.className = 'project-result-count';
  result_count.setAttribute('aria-live', 'polite');

  tools.append(search, result_count);
  panel.append(tools);

  // status filters, only when there is more than one status
  const statuses = new Map();
  for (const project of projects) {
    const key = project_status_key(project);
    if (key && !statuses.has(key)) {
      statuses.set(key, project.status.trim());
    }
  }

  const filter_buttons = [];
  if (statuses.size > 1) {
    const filters = document.createElement('div');
    filters.className = 'project-filters';
    filters.setAttribute('role', 'group');
    filters.setAttribute('aria-label', 'Filter by status');

    for (const [key, label] of [['all', 'All'], ...statuses]) {
      const chip = document.createElement('button');
      chip.type = 'button';
      chip.className = 'project-filter';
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

  // list
  const list = document.createElement('div');
  list.className = 'project-list';
  list.id = 'project-picker';
  list.setAttribute('role', 'group');
  list.setAttribute('aria-label', 'Choose a project');
  panel.append(list);

  function make_row(project, index) {
    const row = document.createElement('button');
    row.type = 'button';
    row.className = 'project-row';
    row.setAttribute('aria-current', String(index === active_index));
    row.setAttribute('aria-label', `Show ${project.title}`);

    const title = document.createElement('span');
    title.className = 'project-row-title';
    title.textContent = project.title;
    row.append(title);

    if (typeof project.status === 'string' && project.status.trim()) {
      const status = document.createElement('span');
      status.className = project_status_key(project) === 'past'
        ? 'project-row-status project-row-status--past'
        : 'project-row-status';
      status.textContent = project.status;
      row.append(status);
    }

    row.addEventListener('click', () => move_to(index));
    return row;
  }

  // render in chunks so the list stays fast with hundreds of projects
  function render_more() {
    const next = matches.slice(rendered, rendered + SELECTOR_CHUNK);
    list.append(...next.map(({ project, index }) => make_row(project, index)));
    rendered += next.length;
  }

  function refresh() {
    matches = [];
    for (const [index, project] of projects.entries()) {
      if (project_matches(project, query, status_filter)) {
        matches.push({ project, index });
      }
    }

    rendered = 0;
    list.replaceChildren();
    list.scrollTop = 0;

    if (matches.length === 0) {
      const empty = document.createElement('p');
      empty.className = 'project-empty';
      empty.textContent = 'No projects found.';
      list.append(empty);
    } else {
      render_more();
    }

    result_count.textContent = matches.length === projects.length
      ? `${projects.length} projects`
      : `${matches.length} of ${projects.length}`;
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
      list.querySelector('.project-row')?.focus();
    } else if (event.key === 'Enter') {
      list.querySelector('.project-row')?.click();
    }
  });

  list.addEventListener('keydown', (event) => {
    const row = event.target.closest('.project-row');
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
      render_project();
      picker_toggle.focus();
    }
  });

  stage.replaceChildren(panel);
  refresh();

  // make sure the current project is rendered, then scroll it into view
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

function move_to(index, direction = 'initial') {
  active_index = (index + projects.length) % projects.length;
  render_project(direction);
}

function show_status(message) {
  const status = document.createElement('p');
  status.className = 'pstatus';
  status.setAttribute('role', 'status');
  status.textContent = message;
  stage.replaceChildren(status);
  count.textContent = '00 / 00';
  previous_button.disabled = true;
  next_button.disabled = true;
  picker_toggle.disabled = true;
  track.hidden = true;
}

picker_toggle.addEventListener('click', () => {
  if (selector_is_open) {
    render_project();
  } else {
    render_project_selector();
  }
});

previous_button.addEventListener('click', () => move_to(active_index - 1, 'down'));
next_button.addEventListener('click', () => move_to(active_index + 1, 'up'));

// position slider: click or drag to jump to any project
function index_from_pointer(event) {
  const rail = track.firstElementChild.getBoundingClientRect();
  const ratio = rail.width > 0
    ? Math.min(1, Math.max(0, (event.clientX - rail.left) / rail.width))
    : 0;
  return Math.round(ratio * (projects.length - 1));
}

function scrub(event) {
  const target = index_from_pointer(event);
  if (target !== active_index) {
    move_to(target);
  }
}

track.addEventListener('pointerdown', (event) => {
  if (projects.length < 2) {
    return;
  }
  is_scrubbing = true;
  try {
    track.setPointerCapture(event.pointerId);
  } catch {
    // capture is optional
  }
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
  if (projects.length > 1 && Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy) * 1.5) {
    move_to(active_index + (dx < 0 ? 1 : -1), dx < 0 ? 'up' : 'down');
  }
});

stage.addEventListener('pointercancel', () => {
  swipe_start = null;
});

carousel.addEventListener('keydown', (event) => {
  if (selector_is_open || projects.length < 2) {
    return;
  }

  const on_track = event.target === track;
  let handled = true;

  if (event.key === 'ArrowLeft') {
    move_to(active_index - 1, 'down');
  } else if (event.key === 'ArrowRight') {
    move_to(active_index + 1, 'up');
  } else if (on_track && event.key === 'Home') {
    move_to(0, 'down');
  } else if (on_track && event.key === 'End') {
    move_to(projects.length - 1, 'up');
  } else if (on_track && event.key === 'PageUp') {
    move_to(Math.max(0, active_index - 10), 'down');
  } else if (on_track && event.key === 'PageDown') {
    move_to(Math.min(projects.length - 1, active_index + 10), 'up');
  } else {
    handled = false;
  }

  if (handled) {
    event.preventDefault();
  }
});

fetch('projects.json')
  .then((response) => {
    if (!response.ok) {
      throw new Error('failed to load projects');
    }
    return response.json();
  })
  .then((data) => {

    projects = data.filter((project) => project && typeof project.title === 'string');

    if (projects.length === 0) {
      show_status('No projects are available yet.');
      return;
    }

    picker_toggle.disabled = false;
    track.hidden = projects.length < 2;

    render_project();
  })
  .catch(() => show_status('an error occured while trying to load projects'));