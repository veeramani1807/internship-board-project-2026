const searchInput = document.getElementById("searchInput");
const domainFilter = document.getElementById("domainFilter");
const locationFilter = document.getElementById("locationFilter");
const modeFilter = document.getElementById("modeFilter");
const clearFilters = document.getElementById("clearFilters");
const retryLoad = document.getElementById("retryLoad");
const internshipGrid = document.getElementById("internshipGrid");
const resultCount = document.getElementById("resultCount");
const loadingState = document.getElementById("loadingState");
const emptyState = document.getElementById("emptyState");
const errorState = document.getElementById("errorState");
const errorMessage = document.getElementById("errorMessage");

let internships = [];

function createTextElement(tagName, className, text) {
  const element = document.createElement(tagName);
  element.className = className;
  element.textContent = text;
  return element;
}

function populateFilter(select, values, label) {
  const allOption = document.createElement("option");
  allOption.value = "";
  allOption.textContent = label;
  select.replaceChildren(allOption);

  [...new Set(values.filter(Boolean))].sort().forEach((value) => {
    const option = document.createElement("option");
    option.value = value;
    option.textContent = value;
    select.append(option);
  });
}

function createInternshipCard(internship) {
  const company = internship.company || "InternHub Partner";
  const initials = internship.companyInitials || internship.title.slice(0, 2).toUpperCase();
  const description = internship.description || "View internship details for eligibility and timeline.";

  const listItem = document.createElement("li");
  const card = document.createElement("a");
  card.className = "internship-card";
  card.href = `details.html?id=${encodeURIComponent(internship.id)}`;
  card.setAttribute("aria-label", `${internship.title} at ${company}. View internship details.`);

  const cardTop = document.createElement("div");
  cardTop.className = "card-top";
  const logo = createTextElement("span", "company-logo", initials);
  logo.setAttribute("aria-hidden", "true");
  cardTop.append(logo, createTextElement("span", "mode-badge", internship.mode));

  const cardInfo = document.createElement("div");
  cardInfo.className = "card-company";
  cardInfo.append(
    createTextElement("span", "company-name", company),
    createTextElement("span", "domain-label", internship.domain)
  );

  const details = document.createElement("div");
  details.className = "card-facts";
  const stipendText = internship.paid && internship.stipendAmount != null
    ? `Paid · ${InternshipBoard.formatMoney(internship.stipendAmount)}/month`
    : (internship.stipend || "Unpaid · No stipend");
  details.append(
    createTextElement("span", "", internship.location),
    createTextElement("span", "", internship.duration),
    createTextElement("span", "card-stipend", stipendText)
  );

  const linkLabel = internship.applications_open === false ? "View details (Closed) →" : "View details →";
  card.append(
    cardTop,
    cardInfo,
    createTextElement("h3", "card-title", internship.title),
    createTextElement("p", "card-description", description),
    details,
    createTextElement("span", "details-link", linkLabel)
  );
  listItem.append(card);
  return listItem;
}

function filterInternships() {
  const query = searchInput.value.trim().toLowerCase();
  const domain = domainFilter.value;
  const location = locationFilter.value;
  const mode = modeFilter.value;

  const matches = internships.filter((internship) => {
    const searchableText = [
      internship.title,
      internship.company,
      internship.description,
      internship.domain,
      internship.location,
      internship.mode,
      internship.duration,
      ...(internship.skills || [])
    ].join(" ").toLowerCase();

    return searchableText.includes(query)
      && (!domain || internship.domain === domain)
      && (!location || internship.location === location)
      && (!mode || internship.mode === mode);
  });

  internshipGrid.replaceChildren(...matches.map(createInternshipCard));
  resultCount.textContent = `Showing ${matches.length} of ${internships.length} internships`;
  emptyState.hidden = matches.length > 0;
}

async function loadInternships() {
  errorState.hidden = true;
  emptyState.hidden = true;
  loadingState.hidden = false;
  internshipGrid.replaceChildren();
  internshipGrid.setAttribute("aria-busy", "true");
  resultCount.textContent = "Loading internships...";
  retryLoad.disabled = true;

  try {
    internships = await InternshipBoard.loadInternships();
    populateFilter(domainFilter, internships.map((item) => item.domain), "All domains");
    populateFilter(locationFilter, internships.map((item) => item.location), "All locations");
    populateFilter(modeFilter, internships.map((item) => item.mode), "All work modes");
    filterInternships();
  } catch (error) {
    internships = [];
    resultCount.textContent = "Internships unavailable";
    errorMessage.textContent = error.message || "Internships could not be loaded. Check your connection and try again.";
    errorState.hidden = false;
    console.error("Could not load internship listings:", error);
  } finally {
    loadingState.hidden = true;
    internshipGrid.removeAttribute("aria-busy");
    retryLoad.disabled = false;
  }
}

[searchInput, domainFilter, locationFilter, modeFilter].forEach((control) => {
  control.addEventListener("input", filterInternships);
  control.addEventListener("change", filterInternships);
});

clearFilters.addEventListener("click", () => {
  searchInput.value = "";
  domainFilter.value = "";
  locationFilter.value = "";
  modeFilter.value = "";
  filterInternships();
  searchInput.focus();
});

retryLoad.addEventListener("click", loadInternships);

InternshipBoard.initializeNavigation();
loadInternships();
