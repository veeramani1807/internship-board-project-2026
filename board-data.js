(() => {
  const apiBase = window.INTERNHUB_API || "http://localhost:3000/api";

  async function apiRequest(path, options = {}) {
    const response = await fetch(`${apiBase}${path}`, {
      ...options,
      credentials: "include",
      headers: { "Content-Type": "application/json", ...(options.headers || {}) }
    });
    const payload = await response.json();
    if (!response.ok) {
      const error = new Error(payload.error?.message || `Request failed (${response.status})`);
      error.status = response.status;
      error.details = payload.error?.details || [];
      throw error;
    }
    return payload.data;
  }

  async function loadInternships() {
    return apiRequest("/internships?limit=100");
  }

  function getInternship(id) { return apiRequest(`/internships/${encodeURIComponent(id)}`); }
  function createApplication(application) {
    return apiRequest("/applications", { method: "POST", body: JSON.stringify(application) });
  }
  function getApplication(id) { return apiRequest(`/applications/${encodeURIComponent(id)}`); }

  function getParameter(name) {
    return new URLSearchParams(window.location.search).get(name);
  }

  function formatDate(value) {
    const date = new Date(`${value}T00:00:00`);
    if (Number.isNaN(date.getTime())) return value || "Not specified";
    return new Intl.DateTimeFormat("en-IN", {
      day: "numeric",
      month: "long",
      year: "numeric"
    }).format(date);
  }

  function formatMoney(value) {
    return new Intl.NumberFormat("en-IN", {
      style: "currency",
      currency: "INR",
      maximumFractionDigits: 0
    }).format(value);
  }

  function fillList(element, items) {
    element.replaceChildren(...items.map((item) => {
      const listItem = document.createElement("li");
      listItem.textContent = item;
      return listItem;
    }));
  }

  function initializeNavigation() {
    const menuToggle = document.getElementById("menuToggle");
    const navLinks = document.getElementById("navLinks");
    const year = document.getElementById("year");

    if (year) year.textContent = new Date().getFullYear();
    if (!menuToggle || !navLinks) return;

    menuToggle.addEventListener("click", () => {
      const isOpen = navLinks.classList.toggle("open");
      menuToggle.setAttribute("aria-expanded", String(isOpen));
      menuToggle.setAttribute("aria-label", isOpen ? "Close navigation menu" : "Open navigation menu");
    });

    navLinks.addEventListener("click", (event) => {
      if (event.target.closest("a") && navLinks.classList.contains("open")) {
        navLinks.classList.remove("open");
        menuToggle.setAttribute("aria-expanded", "false");
        menuToggle.setAttribute("aria-label", "Open navigation menu");
      }
    });
  }

  window.InternshipBoard = Object.freeze({
    loadInternships,
    getInternship,
    apiRequest,
    createApplication,
    getApplication,
    getParameter,
    formatDate,
    formatMoney,
    fillList,
    initializeNavigation
  });
})();
