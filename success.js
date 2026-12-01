function showSuccessError(message) {
  document.getElementById("successStatus").hidden = true;
  document.getElementById("successErrorMessage").textContent = message;
  document.getElementById("successError").hidden = false;
}

function showSavedApplication(application, internship) {
  const submittedDate = new Date(application.submittedAt);
  if (Number.isNaN(submittedDate.getTime())) {
    throw new Error("The saved application's submission date is invalid.");
  }

  document.getElementById("successApplicant").textContent = application.applicantName;
  document.getElementById("successRole").textContent = internship.title;
  document.getElementById("successCompany").textContent = internship.company;
  document.getElementById("successReference").textContent = application.referenceId;
  document.getElementById("successDate").textContent = new Intl.DateTimeFormat("en-IN", {
    dateStyle: "long",
    timeStyle: "short"
  }).format(submittedDate);
  document.getElementById("successDetailsLink").href = `details.html?id=${encodeURIComponent(internship.id)}`;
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
    const [application, internships] = await Promise.all([
      InternshipApplicationStorage.getApplication(referenceId),
      InternshipBoard.loadInternships()
    ]);

    if (!application) {
      showSuccessError("No saved application with this reference was found in this browser. The application was not confirmed.");
      return;
    }

    const internship = internships.find((item) => item.id === application.internshipId);
    if (!internship) {
      showSuccessError("The saved application exists, but its internship details are unavailable.");
      return;
    }

    showSavedApplication(application, internship);
  } catch (error) {
    showSuccessError("The saved application could not be verified in this browser.");
    console.error("Could not verify saved application:", error);
  }
}

loadSuccessPage();
