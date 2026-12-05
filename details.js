function setText(id, value) {
  document.getElementById(id).textContent = value;
}

function showDetailsError(message, allowRetry = false) {
  document.getElementById("detailsStatus").hidden = true;
  document.getElementById("detailsContent").hidden = true;
  document.getElementById("detailsErrorMessage").textContent = message;
  document.getElementById("retryDetails").hidden = !allowRetry;
  document.getElementById("detailsError").hidden = false;
}

function showInternshipDetails(internship) {
  const query = `id=${encodeURIComponent(internship.id)}`;
  const detailsUrl = `details.html?${query}`;
  const applicationUrl = `application.html?${query}`;
  const company = internship.company || "InternHub Partner";
  const initials = internship.companyInitials || internship.title.slice(0, 2).toUpperCase();
  const paidLabel = internship.paid && internship.stipendAmount != null
    ? `Paid · ${InternshipBoard.formatMoney(internship.stipendAmount)} per month`
    : (internship.stipend || "Unpaid · No stipend");

  setText("breadcrumbTitle", internship.title);
  setText("companyLogo", initials);
  setText("detailsDomain", internship.domain);
  setText("detailsCompany", company);
  setText("internshipTitle", internship.title);
  setText("internshipSummary", internship.description || "Review the role information and eligibility details below.");
  setText("companyPanelTitle", company);
  setText("companyAbout", internship.companyAbout || "Details provided by the internship coordinator.");
  setText("companyIndustry", internship.domain);
  setText("companyLocation", internship.companyLocation || internship.location);
  setText("companyWebsite", internship.website || "Not listed");
  setText("internshipOverview", internship.overview || internship.description || "Overview not specified.");
  setText("workSummary", internship.workSummary || "See the responsibilities and skills sections for details.");
  setText("education", internship.educationalQualification || internship.qualification || "Not specified");
  setText("eligiblePrograms", internship.eligiblePrograms.join(", ") || "Open to eligible students");
  setText("eligibleYears", internship.currentYear.join(", ") || "All eligible years");
  setText("requiredSkills", internship.requiredSkills.join(", ") || (internship.skills || []).join(", ") || "Not specified");
  setText("preferredSkills", internship.preferredSkills.join(", ") || "Not specified");
  setText("experience", internship.requiredExperience || "Not specified");
  setText("communication", internship.communicationRequirements || "Not specified");
  setText("eligibility", internship.eligibility || "Not specified");
  setText("selectionProcess", internship.selectionProcess.join(" · ") || "Application review");
  setText("interviewDetails", internship.interviewDetails || "Shared with shortlisted applicants");
  setText("certificate", internship.certificate ? "Available after completion" : "Not provided");
  setText("completionRequirements", internship.completionRequirements || "Not specified");
  setText("mentorship", internship.mentorship || "Not specified");
  setText("factId", internship.id);
  setText("factDomain", internship.domain);
  setText("factLocation", internship.location);
  setText("factMode", internship.mode);
  setText("factDuration", internship.duration);
  setText("factStipend", paidLabel);
  setText("factCommitment", internship.timeCommitment || "Not specified");
  setText("factWorkingDays", internship.workingDays ? `${internship.workingDays} days per week` : "Not specified");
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

  const applyButtons = [document.getElementById("applyNow"), document.getElementById("applySidebar")];
  if (internship.applications_open === false) {
    applyButtons.forEach((button) => {
      button.removeAttribute("href");
      button.setAttribute("aria-disabled", "true");
      button.textContent = "Applications closed";
    });
  } else {
    applyButtons.forEach((button) => {
      button.href = applicationUrl;
      button.removeAttribute("aria-disabled");
      button.textContent = "Apply Now →";
    });
  }

  document.getElementById("detailsStatus").hidden = true;
  document.getElementById("detailsError").hidden = true;
  document.getElementById("detailsContent").hidden = false;
  document.title = `${internship.title} | InternHub`;
  history.replaceState(null, "", detailsUrl);
}

async function loadDetailsPage() {
  const internshipId = InternshipBoard.getParameter("id");
  const statusEl = document.getElementById("detailsStatus");
  const retryButton = document.getElementById("retryDetails");
  document.getElementById("detailsError").hidden = true;
  statusEl.hidden = false;
  retryButton.disabled = true;

  if (!internshipId) {
    showDetailsError("Choose an internship from the listings to view its details.", false);
    retryButton.disabled = false;
    return;
  }

  try {
    const internship = await InternshipBoard.getInternship(internshipId);
    showInternshipDetails(internship);
  } catch (error) {
    const isNotFound = error.status === 404;
    const message = isNotFound
      ? "This internship could not be found. It may have been removed."
      : (error.message || "Internship details could not be loaded. Please try again.");
    showDetailsError(message, !isNotFound);
    console.error("Could not load internship details:", error);
  } finally {
    retryButton.disabled = false;
  }
}

document.getElementById("retryDetails").addEventListener("click", loadDetailsPage);
InternshipBoard.initializeNavigation();
loadDetailsPage();
