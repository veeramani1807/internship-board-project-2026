(() => {
  let internshipsPromise;

  async function loadInternships() {
    if (!internshipsPromise) {
      internshipsPromise = fetch("./internships.json")
        .then((response) => {
          if (!response.ok) {
            throw new Error(`Could not load internships (${response.status})`);
          }
          return response.json();
        })
        .then((data) => {
          if (!data || !Array.isArray(data.internships)
            || !data.internships.every((internship) => (
              typeof internship.id === "string"
              && typeof internship.title === "string"
              && typeof internship.company === "string"
              && typeof internship.description === "string"
              && typeof internship.domain === "string"
              && typeof internship.mode === "string"
              && Array.isArray(internship.skills)
            ))) {
            throw new Error("The internship data has an invalid format");
          }
          return data.internships;
        })
        .catch((error) => {
          internshipsPromise = null;
          throw error;
        });
    }

    return internshipsPromise;
  }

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
    getParameter,
    formatDate,
    formatMoney,
    fillList,
    initializeNavigation
  });
})();
