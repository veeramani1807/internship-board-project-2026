function showSuccessError(message) {
  document.getElementById("successStatus").hidden = true;
  document.getElementById("successErrorMessage").textContent = message;
  document.getElementById("successError").hidden = false;
}

function showSavedApplication(application, internship) {
  const submittedDate = new Date(application.created_at);
  if (Number.isNaN(submittedDate.getTime())) {
    throw new Error("The saved application's submission date is invalid.");
  }

  document.getElementById("successApplicant").textContent = application.applicant_name;
  document.getElementById("successRole").textContent = internship.title;
  document.getElementById("successCompany").textContent = internship.company;
  document.getElementById("successReference").textContent = `INH-${application.id}`;
  document.getElementById("successDate").textContent = new Intl.DateTimeFormat("en-IN", {
    dateStyle: "long",
    timeStyle: "short"
  }).format(submittedDate);
  document.getElementById("successDetailsLink").href = `details.html?id=${encodeURIComponent(application.internship_id)}`;
  document.getElementById("successStatus").hidden = true;
  document.getElementById("successContent").hidden = false;
}

async function loadSuccessPage() {
  InternshipBoard.initializeNavigation();
  const referenceId = InternshipBoard.getParameter("reference");
  if (!referenceId) {
    showSuccessError("A valid application reference was not provided. No success can be confirmed.");
    return;
  }

  try {
    const receiptText = sessionStorage.getItem(`internhubApplicationReceipt:${referenceId}`);
    const application = receiptText ? JSON.parse(receiptText) : null;

    if (!application) {
      showSuccessError("No application confirmation is available for this reference in this browser tab.");
      return;
    }
    if (String(application.id) !== String(referenceId)) {
      showSuccessError("This application confirmation reference does not match the saved receipt.");
      return;
    }

    const internship = await InternshipBoard.getInternship(application.internship_id);

    showSavedApplication(application, internship);
  } catch (error) {
    showSuccessError("The saved application could not be verified in this browser.");
    console.error("Could not verify saved application:", error);
  }
}

loadSuccessPage();
