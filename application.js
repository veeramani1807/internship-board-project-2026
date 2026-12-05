const applicationForm = document.getElementById("applicationForm");
const formErrorSummary = document.getElementById("formErrorSummary");
const submitButton = document.getElementById("submitApplication");
const resumeInput = document.getElementById("resume");
const nameInput = document.getElementById("applicantName");
const phoneInput = document.getElementById("applicantPhone");
const emailInput = document.getElementById("applicantEmail");
const collegeInput = document.getElementById("college");
const graduationInput = document.getElementById("graduationDate");
const motivationInput = document.getElementById("motivation");
const retryLoadButton = document.getElementById("retryApplicationLoad");
const maxResumeBytes = 5 * 1024 * 1024;
const phonePattern = /^\+[1-9]\d{0,2}[ -]?\d{7,14}$/;
const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const graduationPattern = /^\d{4}-(0[1-9]|1[0-2])$/;
let selectedInternship = null;

const errorElements = {
  applicantName: document.getElementById("nameError"),
  applicantEmail: document.getElementById("emailError"),
  applicantPhone: document.getElementById("phoneError"),
  studyYear: document.getElementById("studyYearError"),
  college: document.getElementById("collegeError"),
  interestDomain: document.getElementById("interestDomainError"),
  graduationDate: document.getElementById("graduationDateError"),
  motivation: document.getElementById("motivationError"),
  resume: document.getElementById("resumeError"),
  confirmAccuracy: document.getElementById("confirmAccuracyError")
};

const apiFieldMap = {
  applicant_name: "applicantName",
  applicant_email: "applicantEmail",
  applicant_phone: "applicantPhone",
  current_year: "studyYear",
  college_name: "college",
  domain: "interestDomain",
  expected_graduation: "graduationDate",
  why_join: "motivation"
};

function showLoadError(message, allowRetry = false) {
  document.getElementById("applicationStatus").hidden = true;
  document.getElementById("applicationContent").hidden = true;
  document.getElementById("applicationLoadErrorMessage").textContent = message;
  retryLoadButton.hidden = !allowRetry;
  document.getElementById("applicationLoadError").hidden = false;
}

function showFieldError(field, message) {
  const errorElement = errorElements[field.id];
  field.setAttribute("aria-invalid", String(Boolean(message)));
  if (!errorElement) return;
  errorElement.textContent = message;
  errorElement.hidden = !message;
}

async function validateField(field) {
  let message = "";
  const value = field.type === "checkbox" ? field.checked : field.value.trim();

  if (field.required && !value) {
    message = field.type === "checkbox" ? "Please confirm the application instructions." : "This field is required.";
  } else if (field === nameInput && (value.length < 2 || value.length > 120)) {
    message = "Enter a full name between 2 and 120 characters.";
  } else if (field === emailInput && (field.validity.typeMismatch || value.length > 254 || !emailPattern.test(value))) {
    message = "Enter a valid email address, such as name@example.com.";
  } else if (field === phoneInput && !phonePattern.test(value)) {
    message = "Enter a phone number with country code, for example +91 9876543210.";
  } else if (field === collegeInput && (value.length < 2 || value.length > 200)) {
    message = "Enter a college or university name between 2 and 200 characters.";
  } else if (field === graduationInput && !graduationPattern.test(value)) {
    message = "Select a valid graduation month and year.";
  } else if (field === motivationInput && (value.length < 20 || value.length > 2000)) {
    message = "Please write between 20 and 2000 characters about your motivation.";
  } else if (field === resumeInput && field.files.length > 0) {
    const file = field.files[0];
    const hasPdfExtension = file.name.toLowerCase().endsWith(".pdf");
    const hasPdfType = !file.type || file.type === "application/pdf";
    if (!hasPdfExtension || !hasPdfType) {
      message = "Choose a PDF file for your resume.";
    } else if (file.size > maxResumeBytes) {
      message = "The resume must be 5 MB or smaller.";
    } else {
      try {
        if (await file.slice(0, 5).text() !== "%PDF-") {
          message = "The selected file does not contain a valid PDF signature.";
        }
      } catch (error) {
        message = "The resume file could not be read. Choose another PDF.";
      }
    }
  }

  showFieldError(field, message);
  return message;
}

function getInputValue(name) {
  return applicationForm.elements[name].value.trim();
}

function applyServerValidationErrors(details) {
  if (!Array.isArray(details) || details.length === 0) return false;
  let firstInvalidField = null;

  details.forEach((detail) => {
    const fieldId = apiFieldMap[detail.field];
    const field = fieldId ? document.getElementById(fieldId) : null;
    if (field) {
      showFieldError(field, detail.message);
      if (!firstInvalidField) firstInvalidField = field;
    }
  });

  if (firstInvalidField) firstInvalidField.focus();
  return Boolean(firstInvalidField);
}

async function submitApplication(event) {
  event.preventDefault();
  formErrorSummary.hidden = true;

  const fields = [...applicationForm.querySelectorAll("input, select, textarea")];
  const validationResults = await Promise.all(fields.map(validateField));
  const invalidFields = fields.filter((field, index) => validationResults[index]);
  if (invalidFields.length > 0) {
    formErrorSummary.textContent = "Please correct the highlighted fields before submitting.";
    formErrorSummary.hidden = false;
    invalidFields[0].focus();
    return;
  }

  submitButton.disabled = true;
  submitButton.textContent = "Saving application...";
  applicationForm.setAttribute("aria-busy", "true");

  const application = {
    internship_id: selectedInternship.id,
    applicant_name: getInputValue("name"),
    applicant_email: getInputValue("email"),
    applicant_phone: getInputValue("phone"),
    current_year: getInputValue("studyYear"),
    college_name: getInputValue("college"),
    domain: getInputValue("interestDomain"),
    expected_graduation: getInputValue("graduationDate"),
    why_join: getInputValue("motivation")
  };

  try {
    const saved = await InternshipBoard.createApplication(application);
    sessionStorage.setItem(`internhubApplicationReceipt:${saved.id}`, JSON.stringify({
      id: saved.id,
      internship_id: saved.internship_id,
      applicant_name: saved.applicant_name,
      created_at: saved.created_at
    }));
    window.location.assign(`success.html?reference=${encodeURIComponent(saved.id)}`);
  } catch (error) {
    const mappedFieldErrors = applyServerValidationErrors(error.details);
    if (error.status === 409 && !/closed/i.test(error.message || "")) {
      showFieldError(emailInput, error.message || "An application already exists for this email address.");
    }
    formErrorSummary.textContent = error.message || "The application could not be saved. Please try again.";
    formErrorSummary.hidden = false;
    if (!mappedFieldErrors) formErrorSummary.focus();
    if (error.status !== 409 && error.status !== 400 && error.status !== 429) {
      console.error("Could not save application:", error);
    }
  } finally {
    submitButton.disabled = false;
    submitButton.textContent = "Submit application";
    applicationForm.removeAttribute("aria-busy");
  }
}

async function loadApplicationPage() {
  const internshipId = InternshipBoard.getParameter("id");
  const statusEl = document.getElementById("applicationStatus");
  document.getElementById("applicationLoadError").hidden = true;
  statusEl.hidden = false;
  retryLoadButton.disabled = true;

  if (!internshipId) {
    showLoadError("Select an internship before starting an application.", false);
    retryLoadButton.disabled = false;
    return;
  }

  try {
    selectedInternship = await InternshipBoard.getInternship(internshipId);
    if (selectedInternship.applications_open === false) {
      showLoadError("Applications are currently closed for this internship.", false);
      return;
    }

    const company = selectedInternship.company || "InternHub Partner";
    const initials = selectedInternship.companyInitials || selectedInternship.title.slice(0, 2).toUpperCase();
    document.getElementById("applicationCompanyLogo").textContent = initials;
    document.getElementById("applicationCompany").textContent = company;
    document.getElementById("applicationRole").textContent = selectedInternship.title;
    document.getElementById("applicationMode").textContent = selectedInternship.mode;
    document.getElementById("applicationLocation").textContent = selectedInternship.location;
    document.getElementById("detailsBreadcrumb").textContent = selectedInternship.title;
    document.getElementById("detailsBreadcrumb").href = `details.html?id=${encodeURIComponent(selectedInternship.id)}`;
    document.getElementById("backToDetails").href = `details.html?id=${encodeURIComponent(selectedInternship.id)}`;
    document.getElementById("cancelApplication").href = "index.html#internships";
    statusEl.hidden = true;
    document.getElementById("applicationContent").hidden = false;
    document.title = `Apply: ${selectedInternship.title} | InternHub`;
  } catch (error) {
    const isNotFound = error.status === 404;
    const message = isNotFound
      ? "This internship could not be found. Return to the listings to choose another role."
      : (error.message || "The internship information could not be loaded. Please try again.");
    showLoadError(message, !isNotFound);
    console.error("Could not load application details:", error);
  } finally {
    retryLoadButton.disabled = false;
  }
}

Object.entries(errorElements).forEach(([fieldId]) => {
  const field = document.getElementById(fieldId);
  field.addEventListener("input", () => validateField(field));
  field.addEventListener("change", () => validateField(field));
});

document.getElementById("motivationSuggestion").addEventListener("change", (event) => {
  if (event.target.value === "other") {
    motivationInput.value = "";
    motivationInput.focus();
  } else if (event.target.value) {
    motivationInput.value = event.target.value;
  }
  validateField(motivationInput);
});

applicationForm.addEventListener("submit", submitApplication);
applicationForm.addEventListener("reset", () => {
  window.setTimeout(() => {
    formErrorSummary.hidden = true;
    Object.keys(errorElements).forEach((fieldId) => {
      const field = document.getElementById(fieldId);
      showFieldError(field, "");
    });
  }, 0);
});

retryLoadButton.addEventListener("click", loadApplicationPage);
InternshipBoard.initializeNavigation();
loadApplicationPage();
