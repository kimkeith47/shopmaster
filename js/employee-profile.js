/* =====================================
   SHOPMASTER — EMPLOYEE PROFILE
===================================== */

(() => {
  const member = JSON.parse(
    sessionStorage.getItem("shopmaster-member") || "null"
  );

  if (!member) {
    location.href = "login.html";
    return;
  }

  const fields = {
    "profile-name": member.fullName,
    "profile-username": member.username,
    "profile-email": member.email,
    "profile-phone": member.phone,
    "profile-id": member.employeeCode || member.$id || member.userId
  };

  Object.entries(fields).forEach(([id, value]) => {
    const element = document.getElementById(id);
    if (element) element.value = value || "—";
  });
})();