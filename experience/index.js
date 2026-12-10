const carousel = document.querySelector('[dpc]');
const stage = carousel.querySelector('[data-pstage]');
const dots = carousel.querySelector('[data-project-dots]');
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
// skills_toggle.addEventListener('click', () => {
//   const is_open = skills_section.hidden;

//   if (is_open) {
//     if (!about_section.hidden) {
//       close_section(about_section, about_toggle, 'about');
//     }
//     skills_section.hidden = false;
//     requestAnimationFrame(() => skills_section.classList.add('is-visible'));
//     update_projects_visibility();
//   } else {
//     skills_section.classList.remove('is-visible');
//     skills_section.addEventListener('transitionend', () => {
//       if (!skills_section.classList.contains('is-visible')) {
//         skills_section.hidden = true;
//         update_projects_visibility();
//       }
//     }, { once: true });
//   }

//   skills_toggle.setAttribute('aria-expanded', String(is_open));
//   skills_toggle.setAttribute('aria-label', is_open ? 'Hide skills' : 'Show skills');
// });
// about section
// about_toggle.addEventListener('click', () => {
//   const is_open = about_section.hidden;

//   if (is_open) {
//     if (!skills_section.hidden) {
//       close_section(skills_section, skills_toggle, 'skills');
//     }
//     about_section.hidden = false;
//     requestAnimationFrame(() => about_section.classList.add('is-visible'));
//     update_projects_visibility();
//   } else {
//     about_section.classList.remove('is-visible');
//     about_section.addEventListener('transitionend', () => {
//       if (!about_section.classList.contains('is-visible')) {
//         about_section.hidden = true;
//         update_projects_visibility();
//       }
//     }, { once: true });
//   }

//   about_toggle.setAttribute('aria-expanded', String(is_open));
//   about_toggle.setAttribute('aria-label', is_open ? 'Hide about' : 'Show about');
// });

function render_project(direction = 'initial') {
  selector_is_open = false;
  picker_toggle.setAttribute('aria-expanded', 'false');
  picker_toggle.textContent = 'Choose';
  previous_button.hidden = false;
  next_button.hidden = false;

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
      item.textContent = tag;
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
    link.setAttribute('aria-label', `View ${project.title} project`);
    project_links.append(link);
  }

  if (project.githuburl) {
    const link = document.createElement('a');
    link.className = 'project-link';
    link.href = project.githuburl;
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    link.textContent = 'View on GitHub ↗️';
    link.setAttribute('aria-label', `View ${project.title} on GitHub`);
    project_links.append(link);
  }

  if (project_links.childElementCount > 0) {
    slide.append(project_links);
  }

  stage.replaceChildren(slide);
  count.textContent = `${String(active_index + 1).padStart(2, '0')} / ${String(projects.length).padStart(2, '0')}`;
  previous_button.disabled = projects.length < 2;
  next_button.disabled = projects.length < 2;

  for (const [index, dot] of [...dots.children].entries()) {
    dot.setAttribute('aria-current', String(index === active_index));
  }
}

function render_project_selector() {
  selector_is_open = true;
  picker_toggle.setAttribute('aria-expanded', 'true');
  picker_toggle.textContent = 'Back';
  previous_button.hidden = true;
  next_button.hidden = true;

  const selector_panel = document.createElement('div');
  selector_panel.className = 'project-selector-panel';

  const selector = document.createElement('div');
  selector.className = 'project-selector';
  selector.id = 'project-picker';
  selector.setAttribute('role', 'group');
  selector.setAttribute('aria-label', 'Choose a project');

  const scroll_hint = document.createElement('p');
  scroll_hint.className = 'project-selector-hint';
  scroll_hint.textContent = 'Scroll for more ↓';
  scroll_hint.hidden = true;

  for (const [index, project] of projects.entries()) {
    const option = document.createElement('button');
    option.type = 'button';
    option.className = 'project-option';
    option.setAttribute('aria-current', String(index === active_index));
    option.setAttribute('aria-label', `Show ${project.title}`);

    if (typeof project.image === 'string' && project.image.trim()) {
      const image = document.createElement('img');
      image.src = project.image;
      image.alt = '';
      image.loading = 'lazy';
      image.draggable = false;
      option.append(image);
    }

    const details = document.createElement('span');
    details.className = 'project-option-details';

    const number = document.createElement('span');
    number.className = 'project-option-number';
    number.textContent = String(index + 1).padStart(2, '0');

    const title = document.createElement('span');
    title.className = 'project-option-title';
    title.textContent = project.title;
    details.append(number, title);

    if (index === active_index) {
      const selected = document.createElement('span');
      selected.className = 'project-option-selected';
      selected.textContent = 'Selected';
      details.append(selected);
    }

    option.append(details);
    option.addEventListener('click', () => move_to(index));
    selector.append(option);
  }

  selector_panel.append(selector, scroll_hint);
  stage.replaceChildren(selector_panel);
  if (selector.scrollHeight > selector.clientHeight) {
    selector_panel.classList.add('has-more');
    scroll_hint.hidden = false;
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

carousel.addEventListener('keydown', (event) => {
  if (selector_is_open) {
    return;
  }

  if (event.key === 'ArrowLeft' && projects.length > 1) {
    move_to(active_index - 1, 'down');
  } else if (event.key === 'ArrowRight' && projects.length > 1) {
    move_to(active_index + 1, 'up');
  }
});

fetch('work.json')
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
    dots.replaceChildren(...projects.map((project, index) => {
      const dot = document.createElement('button');
      dot.type = 'button';
      dot.className = 'cdott';
      dot.textContent = String(index + 1).padStart(2, '0');
      dot.setAttribute('aria-label', `Show project ${index + 1}: ${project.title}`);
      dot.setAttribute('aria-current', String(index === active_index));
      dot.addEventListener('click', () => move_to(index));
      return dot;
    }));

    render_project();
  })
  .catch(() => show_status('an error occured while trying to load projects'));