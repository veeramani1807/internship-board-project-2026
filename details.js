function setText(id, value) {
  document.getElementById(id).textContent = value;
}

function showDetailsError(message) {
  document.getElementById("detailsStatus").hidden = true;
  document.getElementById("detailsContent").hidden = true;
  document.getElementById("detailsErrorMessage").textContent = message;
  document.getElementById("detailsError").hidden = false;
}

function showInternshipDetails(internship) {
  const query = `id=${encodeURIComponent(internship.id)}`;
  const detailsUrl = `details.html?${query}`;
  const applicationUrl = `application.html?${query}`;
  const paidLabel = internship.paid
    ? `Paid · ${InternshipBoard.formatMoney(internship.stipendAmount)} per month`
    : "Unpaid · No stipend";

  setText("breadcrumbTitle", internship.title);
  setText("companyLogo", internship.companyInitials);
  setText("detailsDomain", internship.domain);
  setText("detailsCompany", internship.company);
  setText("internshipTitle", internship.title);
  setText("internshipSummary", internship.description);
  setText("companyPanelTitle", internship.company);
  setText("companyAbout", internship.companyAbout);
  setText("companyIndustry", internship.domain);
  setText("companyLocation", internship.companyLocation);
  setText("companyWebsite", internship.website);
  setText("internshipOverview", internship.overview);
  setText("workSummary", internship.workSummary);
  setText("education", internship.educationalQualification);
  setText("eligiblePrograms", internship.eligiblePrograms.join(", "));
  setText("eligibleYears", internship.currentYear.join(", "));
  setText("requiredSkills", internship.requiredSkills.join(", "));
  setText("preferredSkills", internship.preferredSkills.join(", "));
  setText("experience", internship.requiredExperience);
  setText("communication", internship.communicationRequirements);
  setText("eligibility", internship.eligibility);
  setText("selectionProcess", internship.selectionProcess.join(" · "));
  setText("interviewDetails", internship.interviewDetails);
  setText("certificate", internship.certificate ? "Available after completion" : "Not provided");
  setText("completionRequirements", internship.completionRequirements);
  setText("mentorship", internship.mentorship);
  setText("factId", internship.id);
  setText("factDomain", internship.domain);
  setText("factLocation", internship.location);
  setText("factMode", internship.mode);
  setText("factDuration", internship.duration);
  setText("factStipend", paidLabel);
  setText("factCommitment", internship.timeCommitment);
  setText("factWorkingDays", `${internship.workingDays} days per week`);
  setText("factPaid", internship.paid ? "Paid" : "Unpaid");
  setText("factStart", InternshipBoard.formatDate(internship.startDate));
  setText("factEnd", InternshipBoard.formatDate(internship.endDate));
  setText("factDeadline", InternshipBoard.formatDate(internship.deadline));
  setText("factOpenings", `${internship.openings} ${internship.openings === 1 ? "position" : "positions"}`);

  InternshipBoard.fillList(document.getElementById("responsibilitiesList"), internship.responsibilities);
  InternshipBoard.fillList(document.getElementById("tasksList"), internship.tasks);
  InternshipBoard.fillList(document.getElementById("skillsLearnList"), internship.skillsLearn);
  InternshipBoard.fillList(document.getElementById("toolsList"), internship.tools);
  InternshipBoard.fillList(document.getElementById("outcomesList"), internship.outcomes);
  InternshipBoard.fillList(document.getElementById("applicantInstructions"), internship.applicantInstructions);

  document.getElementById("applyNow").href = applicationUrl;
  document.getElementById("applySidebar").href = applicationUrl;
  document.getElementById("detailsStatus").hidden = true;
  document.getElementById("detailsContent").hidden = false;
  document.title = `${internship.title} | InternHub`;
  history.replaceState(null, "", detailsUrl);
}

async function loadDetailsPage() {
  InternshipBoard.initializeNavigation();
  const internshipId = InternshipBoard.getParameter("id");
  if (!internshipId) {
    showDetailsError("Choose an internship from the listings to view its details.");
    return;
  }

  try {
    const internships = await InternshipBoard.loadInternships();
    const internship = internships.find((item) => item.id === internshipId);
    if (!internship) {
      showDetailsError("This internship could not be found. It may have been removed from the sample listings.");
      return;
    }
    showInternshipDetails(internship);
  } catch (error) {
    showDetailsError("Internship details could not be loaded. Please return to the listings and try again.");
    console.error("Could not load internship details:", error);
  }
}

loadDetailsPage();
