// Both missions use the same five neutral camera views of Falak's spacecraft.
const preview = index => new URL(`./assets/fleet/pose-${index % 5}.webp`, import.meta.url).href;

export const orbitName = plane => `Orbit ${String.fromCharCode(65 + plane)}`;

export function fleetGroups(satellites, byOrbit) {
  const groups = new Map();
  for (const sat of satellites) {
    const plane = byOrbit ? sat.plane : null;
    if (!groups.has(plane)) {
      groups.set(plane, {
        title: byOrbit ? orbitName(plane) : 'Original',
        textColor: byOrbit ? sat.orbit_color : null,
        members: []
      });
    }
    groups.get(plane).members.push({ index: sat.index, name: sat.name, image: preview(sat.index) });
  }
  return [...groups.values()];
}

export function setSatelliteTrigger(button, satellite, color) {
  if (button.value === String(satellite.index) && button.textContent === satellite.name) return;
  button.value = String(satellite.index);
  button.textContent = satellite.name;
  button.style.color = color;
  button.setAttribute('aria-label', 'Select satellite, current selection ' + satellite.name);
}

function makeGroup(group, selected, byOrbit) {
  const section = document.createElement('div');
  section.className = 'fleet-group';
  section.setAttribute('role', 'group');
  section.setAttribute('aria-label', group.title);
  if (byOrbit) {
    const heading = document.createElement('h3');
    heading.innerHTML = '<span></span><small></small>';
    heading.firstElementChild.textContent = group.title;
    heading.firstElementChild.style.color = group.textColor;
    heading.lastElementChild.textContent = group.members.length + ' satellites';
    section.append(heading);
  }
  const grid = document.createElement('div');
  grid.className = 'fleet-grid';
  for (const member of group.members) {
    const option = document.createElement('button');
    option.type = 'button';
    option.className = 'fleet-option';
    option.value = String(member.index);
    option.setAttribute('aria-pressed', String(member.index === selected));
    option.autofocus = member.index === selected;
    option.innerHTML = '<img alt="" width="480" height="280" draggable="false"><span></span>' +
      '<svg class="fleet-check" aria-hidden="true" viewBox="0 0 16 16"><path d="m2 8 4 4 8-8"/></svg>';
    option.firstElementChild.src = member.image;
    const label = option.querySelector('span');
    label.textContent = member.name;
    if (group.textColor) label.style.color = group.textColor;
    grid.append(option);
  }
  section.append(grid);
  return section;
}

// Keep the spacecraft visible beside the menu. Compact screens use a centered dialog.
function positionMenu(dialog, trigger) {
  const panel = trigger.closest('.satellite-panel, .eh-craft-card').getBoundingClientRect();
  const gap = 12, left = panel.left - dialog.offsetWidth - gap;
  if (left < gap) {
    dialog.style.removeProperty('inset');
    dialog.style.removeProperty('margin');
    return;
  }
  const anchor = trigger.getBoundingClientRect();
  const target = anchor.top + (anchor.height - dialog.offsetHeight) / 2;
  const bottomLimit = innerHeight - dialog.offsetHeight - gap;
  const belowNav = document.querySelector('.app-header').getBoundingClientRect().bottom + gap;
  const topLimit = belowNav <= bottomLimit ? Math.max(gap, belowNav) : gap;
  const top = Math.max(topLimit, Math.min(target, bottomLimit));
  dialog.style.inset = `${top}px auto auto ${left}px`;
  dialog.style.margin = '0';
}

function moveFocus(event, options) {
  const at = options.indexOf(event.target);
  if (at < 0 || event.altKey || event.metaKey || event.ctrlKey) return;
  const cols = Number(getComputedStyle(event.target).getPropertyValue('--columns'));
  const ends = { Home: 0, End: options.length - 1 };
  const delta = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -cols, ArrowDown: cols };
  let next;
  if (Object.hasOwn(ends, event.key)) next = ends[event.key];
  else if (Object.hasOwn(delta, event.key)) next = at + delta[event.key];
  else if (/^[a-z]$/i.test(event.key)) {
    for (let i = 1; i <= options.length; i++) {
      const candidate = (at + i) % options.length;
      if (options[candidate].textContent[0].toLowerCase() === event.key.toLowerCase()) {
        next = candidate;
        break;
      }
    }
  }
  if (next === undefined) return;
  event.preventDefault();
  options[Math.min(Math.max(next, 0), options.length - 1)].focus();
}

export function bindSatellitePicker(trigger, satellites, onSelect, byOrbit = false) {
  function open() {
    if (trigger.disabled || trigger.getAttribute('aria-expanded') === 'true') return;
    const dialog = document.createElement('dialog');
    dialog.className = byOrbit ? 'fleet-menu fleet-orbits' : 'fleet-menu';
    dialog.setAttribute('aria-label', byOrbit ? 'Select enhanced satellite' : 'Select original satellite');
    dialog.innerHTML = '<header><h2></h2><small></small>' +
      '<button type="button" class="fleet-close" aria-label="Close satellite list">' +
      '<svg class="icon" aria-hidden="true"><use href="#i-close"/></svg></button></header>' +
      '<div class="fleet-body"></div>';
    dialog.querySelector('h2').textContent = byOrbit ? 'Enhancement' : 'Original';
    dialog.querySelector('header small').textContent = satellites.length + ' satellites';
    const container = dialog.querySelector('.fleet-body');
    for (const group of fleetGroups(satellites, byOrbit)) {
      container.append(makeGroup(group, Number(trigger.value), byOrbit));
    }
    const options = [...container.querySelectorAll('.fleet-option')];
    const close = () => dialog.close();
    const position = () => positionMenu(dialog, trigger);
    dialog.querySelector('.fleet-close').onclick = close;
    dialog.onclick = event => {
      const item = event.target.closest('.fleet-option');
      if (item) {
        close();
        onSelect(Number(item.value));
      } else if (event.target === dialog) {
        const rect = dialog.getBoundingClientRect();
        if (event.clientX < rect.left || event.clientX > rect.right ||
            event.clientY < rect.top || event.clientY > rect.bottom) close();
      }
    };
    dialog.onkeydown = event => {
      if (event.key === 'Escape') event.stopPropagation();
      else moveFocus(event, options);
    };
    dialog.onclose = () => {
      window.removeEventListener('resize', position);
      window.removeEventListener('hashchange', close);
      trigger.setAttribute('aria-expanded', 'false');
      dialog.remove();
    };
    window.addEventListener('resize', position);
    window.addEventListener('hashchange', close);
    document.body.append(dialog);
    trigger.setAttribute('aria-expanded', 'true');
    dialog.showModal();
    position();
  }
  trigger.onclick = open;
  trigger.onkeydown = event => {
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      open();
    }
  };
}
