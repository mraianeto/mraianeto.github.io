// Renders assets/json/cv.json as al-folio CV cards (replaces _layouts/cv.liquid).
//
// The JSON follows al-folio's _data/cv.yml: a list of sections
//   { "title": ..., "type": "map" | "time_table" | "list" | "nested_list", "contents": [...] }
// Small additions: a section may have an "intro" paragraph; a time_table may contain
// { "subheading": "..." } rows and highlighted boxes { "highlight": "Box title", "items": ["...", "..."] }
// (one item per row); an entry with "completed": true (a finished degree) gets a tinted bar with a
// graduation-cap icon, its year and its title in a plasma gradient. Strings may contain HTML.
(function () {
  const items = (list, cls) =>
    `<ul class="${cls}">${list
      .map((item) =>
        item && item.contents
          ? `<li><span class="item-title">${item.title}</span><ul class="subitems">${item.contents.map((s) => `<li><span class="subitem">${s}</span></li>`).join("")}</ul></li>`
          : `<li><span class="item">${item}</span></li>`,
      )
      .join("")}</ul>`;

  function linkButtons(links, nameKey) {
    return links
      .filter((item) => item.link)
      .map(
        (item) =>
          `<div class="container-link-button"><a href="${item.link}" target="_blank" rel="noopener noreferrer" class="btncv z-depth-0">${item[nameKey] || "doc"}</a></div>`,
      )
      .join("");
  }

  function map(entry) {
    const rows = entry.contents
      .map((c) => {
        let value = "";
        if (c.value) value = `<td class="p-1 pl-2 font-weight-light text">${c.value}</td>`;
        if (c.links) value = `<td class="p-1 pl-2 font-weight-light text"><div class="container-pdf d-flex flex-wrap">${linkButtons(c.links, "name")}</div></td>`;
        return `<tr><td class="p-1 pr-2 font-weight-bold"><b>${c.name}</b></td>${value}</tr>`;
      })
      .join("");
    return `<table class="table table-cv table-sm table-borderless table-responsive">${rows}</table>`;
  }

  function list(entry) {
    return `<ul class="card-text font-weight-light list-group list-group-flush">${entry.contents.map((c) => `<li class="list-group-item">${c}</li>`).join("")}</ul>`;
  }

  function nestedList(entry) {
    return `<ul class="card-text font-weight-light list-group list-group-flush">${entry.contents
      .map((c) => `<li class="list-group-item"><h5 class="font-italic">${c.title}</h5>${c.items ? items(c.items, "subitems") : ""}</li>`)
      .join("")}</ul>`;
  }

  function timeTableItem(c) {
    if (c.subheading) return `<li class="list-group-item list-group-subheading">${c.subheading}</li>`;
    if (c.highlight)
      return `<li class="list-group-item cv-highlight-item">
        <div class="cv-highlight">
          <div class="cv-highlight-title">${c.highlight}</div>
          <ul class="cv-highlight-list">${(c.items || []).map((item) => `<li>${item}</li>`).join("")}</ul>
        </div>
      </li>`;
    const badge = `<span class="badge font-weight-bold danger-color-dark text-uppercase align-middle" style="min-width: 75px">${c.year}</span>`;
    const location = c.location ? `<tr><td><p class="location"><i class="fa-solid fa-location-dot iconlocation"></i> ${c.location}</p></td></tr>` : "";
    const date = c.year
      ? `<div class="col-xs-2 col-sm-2 col-md-2 text-center cv-date" style="width: 75px">
           <table class="table-cv"><tbody>
             ${c.completed ? location : `<tr><td>${badge}</td></tr>${location}`}
           </tbody></table>
         </div>`
      : "";
    // The university's name (before the first comma) links to "institution_url" when there is one.
    const cut = c.institution ? (c.institution.indexOf(", ") + 1 || c.institution.length + 1) - 1 : 0;
    const instName = c.institution ? c.institution.slice(0, cut) : "";
    const link = (inner, cls = "") =>
      c.institution_url ? `<a href="${c.institution_url}"${cls} target="_blank" rel="noopener noreferrer">${inner}</a>` : inner;
    const institution = c.institution ? link(instName) + c.institution.slice(cut) : "";
    // With a university logo ("institution_icon", as in Education): one line, as in the PDF:
    // name, small linked logo, the rest of the place · department or group.
    const logoPlace = c.institution_icon
      ? `<div class="cv-inst ml-1 ml-md-4">${link(instName)}${link(`<img src="${c.institution_icon}" alt="Logo of ${instName}">`, ' class="cv-inst-logo"')}${c.institution.slice(cut)}${c.department ? `<span class="cv-inst-sep"> · </span><span class="cv-inst-dept">${c.department}</span>` : ""}</div>`
      : "";
    const place = logoPlace ||
      (c.institution || c.department
        ? `<table class="table-cv ml-1 ml-md-4 institution"><tbody>
             ${c.institution ? `<tr><td style="vertical-align: top; text-align: center" class="institution"><i class="fa-solid fa-building-columns iconinstitution"></i></td><td class="institution">${institution}</td></tr>` : ""}
             ${c.department ? `<tr><td style="vertical-align: top; text-align: center" class="department"><i class="fa-regular fa-circle-dot icondepartment"></i></td><td class="department">${c.department}</td></tr>` : ""}
           </tbody></table>`
        : "");
    // A finished degree: icon, year and title in a tinted bar above the details.
    const completedBar = c.completed
      ? `<div class="row cv-completed-bar">
          <div class="col-xs-2 col-sm-2 col-md-2 text-center cv-date" style="width: 75px">
            <span class="cv-completed-year"><i class="fa-solid fa-graduation-cap cv-completed-icon" role="img" aria-label="Completed" title="Completed"></i>${badge}</span>
          </div>
          <div class="col-xs-10 col-sm-10 col-md-10 mt-2 mt-md-0">
            <h6 class="title font-weight-bold ml-1 ml-md-4"><span class="cv-gradient-text">${c.title}</span></h6>
          </div>
        </div>`
      : "";
    return `<li class="list-group-item${c.completed ? " cv-completed" : ""}">
      ${completedBar}
      <div class="row">
        ${date}
        <div class="col-xs-10 col-sm-10 col-md-10 mt-2 mt-md-0">
          ${c.title && !c.completed ? `<h6 class="title font-weight-bold ml-1 ml-md-4">${c.title}</h6>` : ""}
          ${place}
          ${c.maindescription ? `<div class="ml-1 ml-md-4">${c.maindescription}</div>` : ""}
          ${c.description ? items(c.description, "items") : ""}
          ${c.items ? items(c.items, "items") : ""}
          ${c.linkitems ? `<div class="container-links ml-1 ml-md-4">${linkButtons(c.linkitems, "linkname")}</div>` : ""}
        </div>
      </div>
    </li>`;
  }

  function timeTable(entry) {
    return `<ul class="card-text font-weight-light list-group list-group-flush">${entry.contents.map(timeTableItem).join("")}</ul>`;
  }

  const RENDERERS = { map, list, nested_list: nestedList, time_table: timeTable };

  function render(container, sections) {
    container.innerHTML = sections
      .map((entry) => {
        const id = entry.title.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "");
        const body = RENDERERS[entry.type] ? RENDERERS[entry.type](entry) : entry.contents;
        return `<a class="anchor" id="${id}"></a>
          <div class="card mt-3 p-3 cv-card-${id}">
            <h3 class="card-title font-weight-medium">${entry.title}</h3>
            ${entry.intro ? `<p class="card-intro">${entry.intro}</p>` : ""}
            <div>${body}</div>
          </div>`;
      })
      .join("");
    // Jump to #section once the cards exist.
    if (window.location.hash) {
      const target = document.getElementById(decodeURIComponent(window.location.hash.slice(1)));
      if (target) target.scrollIntoView();
    }
  }

  document.addEventListener("DOMContentLoaded", async () => {
    const container = document.querySelector("[data-cv]");
    if (!container) return;
    try {
      const response = await fetch(container.dataset.cv, { cache: "no-cache" });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      render(container, await response.json());
    } catch (error) {
      container.innerHTML = `<p>Could not load the CV (${error.message}). Download the <a href="/assets/pdf/cv.pdf">PDF</a> instead.</p>`;
    }
  });
})();
