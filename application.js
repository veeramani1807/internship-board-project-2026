const applicationForm = document.getElementById("applicationForm");
const formErrorSummary = document.getElementById("formErrorSummary");
const submitButton = document.getElementById("submitApplication");
const resumeInput = document.getElementById("resume");
const phoneInput = document.getElementById("applicantPhone");
const emailInput = document.getElementById("applicantEmail");
const motivationInput = document.getElementById("motivation");
const maxResumeBytes = 5 * 1024 * 1024;
const phonePattern = /^\+[1-9]\d{0,2}[ -]?\d{7,14}$/;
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

function showLoadError(message) {
  document.getElementById("applicationStatus").hidden = true;
  document.getElementById("applicationContent").hidden = true;
  document.getElementById("applicationLoadErrorMessage").textContent = message;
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
  } else if (field === emailInput && field.validity.typeMismatch) {
    message = "Enter a valid email address, such as name@example.com.";
  } else if (field === phoneInput && !phonePattern.test(field.value.trim())) {
    message = "Enter a phone number with country code, for example +91 9876543210.";
  } else if (field === motivationInput && value.length < 20) {
    message = "Please write at least 20 characters about your motivation.";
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

function createReferenceId() {
  const token = window.crypto && typeof window.crypto.randomUUID === "function"
    ? window.crypto.randomUUID()
    : `${Date.now()}-${Math.random().toString(36).slice(2)}`;
  return `INH-${token.toUpperCase()}`;
}

function getInputValue(name) {
  return applicationForm.elements[name].value.trim();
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
  const resume = resumeInput.files[0] || null;
  const referenceId = createReferenceId();
  const application = {
    referenceId,
    internshipId: selectedInternship.id,
    applicantName: getInputValue("name"),
    email: getInputValue("email"),
    emailNormalized: getInputValue("email").toLowerCase(),
    phone: getInputValue("phone"),
    studyYear: getInputValue("studyYear"),
    college: getInputValue("college"),
    interestDomain: getInputValue("interestDomain"),
    graduationDate: getInputValue("graduationDate"),
    motivation: getInputValue("motivation"),
    additionalSkills: getInputValue("additionalSkills"),
    previousExperience: getInputValue("previousExperience"),
    instructionsAccepted: document.getElementById("confirmAccuracy").checked,
    resumeFileName: resume ? resume.name : "",
    resumeFile: resume,
    submittedAt: new Date().toISOString()
  };

  try {
    await InternshipApplicationStorage.saveApplication(application);
    window.location.assign(`success.html?reference=${encodeURIComponent(referenceId)}`);
  } catch (error) {
    formErrorSummary.textContent = error.message || "The application could not be saved in this browser.";
    formErrorSummary.hidden = false;
    formErrorSummary.focus();
    if (error.name !== "DuplicateApplicationError") {
      console.error("Could not save demo application:", error);
    }
  } finally {
    submitButton.disabled = false;
    submitButton.textContent = "Submit application";
    applicationForm.removeAttribute("aria-busy");
  }
}

async function loadApplicationPage() {
  InternshipBoard.initializeNavigation();
  const internshipId = InternshipBoard.getParameter("id");
  if (!internshipId) {
    showLoadError("Select an internship before starting an application.");
    return;
  }

  try {
    const internships = await InternshipBoard.loadInternships();
    selectedInternship = internships.find((internship) => internship.id === internshipId);
    if (!selectedInternship) {
      showLoadError("This internship could not be found. Return to the listings and choose another role.");
      return;
    }

    document.getElementById("applicationCompanyLogo").textContent = selectedInternship.companyInitials;
    document.getElementById("applicationCompany").textContent = selectedInternship.company;
    document.getElementById("applicationRole").textContent = selectedInternship.title;
    document.getElementById("applicationMode").textContent = selectedInternship.mode;
    document.getElementById("applicationLocation").textContent = selectedInternship.location;
    document.getElementById("detailsBreadcrumb").textContent = selectedInternship.title;
    document.getElementById("detailsBreadcrumb").href = `details.html?id=${encodeURIComponent(selectedInternship.id)}`;
    document.getElementById("backToDetails").href = `details.html?id=${encodeURIComponent(selectedInternship.id)}`;
    document.getElementById("cancelApplication").href = "index.html#internships";
    document.getElementById("applicationStatus").hidden = true;
    document.getElementById("applicationContent").hidden = false;
    document.title = `Apply: ${selectedInternship.title} | InternHub`;
  } catch (error) {
    showLoadError("The internship information could not be loaded. Return to the listings and try again.");
    console.error("Could not load application details:", error);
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

loadApplicationPage();
