/// Relative paths appended to `AppConfig.apiBaseUrl`.
///
/// Kept in one place so a backend contract change is a single-file edit.
abstract final class ApiEndpoints {
  // Meta
  static const String taxonomy = '/meta/taxonomy';
  static const String appVersion = '/meta/app-version';

  // Auth
  static const String register = '/auth/register';
  static const String login = '/auth/login';
  static const String phoneCode = '/auth/phone/code';
  static const String phoneVerify = '/auth/phone/verify';
  static const String logout = '/auth/logout';
  static const String refresh = '/auth/refresh';
  static const String forgotPassword = '/auth/forgot-password';
  // Google sign-in has no endpoint in the contract yet (the button shows
  // "coming soon"); add it here when the backend ships one.

  // Profile
  static const String me = '/me';
  static const String myProfile = '/me/profile';
  static const String myExperience = '/me/experience';
  static String myExperienceItem(String id) => '/me/experience/$id';
  static const String myProjects = '/me/projects';
  static String myProject(String id) => '/me/projects/$id';
  static const String mySkills = '/me/skills';
  static const String myVerification = '/me/verification';
  static const String myVerificationDocuments = '/me/verification/documents';
  static const String myVerificationSubmit = '/me/verification/submit';
  static const String myNotifications = '/me/notifications';
  static String myNotificationRead(String id) => '/me/notifications/$id/read';
  static const String myNotificationsReadAll = '/me/notifications/read-all';
  static const String myApplications = '/me/applications';
  static String myApplicationWithdraw(String id) =>
      '/me/applications/$id/withdraw';

  // Content
  static const String news = '/news';
  static String newsDetail(String id) => '/news/$id';
  static String newsRelated(String id) => '/news/$id/related';
  static String newsSave(String id) => '/news/$id/save';
  static String newsLike(String id) => '/news/$id/like';
  static String newsComments(String id) => '/news/$id/comments';
  static String newsComment(String id, String commentId) =>
      '/news/$id/comments/$commentId';
  static const String companies = '/companies';
  static String company(String id) => '/companies/$id';
  static String companyFollow(String id) => '/companies/$id/follow';
  static String companyProjects(String id) => '/companies/$id/projects';
  static String companyOpportunities(String id) =>
      '/companies/$id/opportunities';
  static const String opportunities = '/opportunities';
  static String opportunity(String id) => '/opportunities/$id';
  static const String professionals = '/professionals';
  static const String discoverCounts = '/discover/counts';

  // Company workspace (company accounts)
  static const String myCompany = '/company';
  static const String myCompanyStats = '/company/stats';
  static const String myCompanyProjects = '/company/projects';
  static String myCompanyProject(String id) => '/company/projects/$id';
  static const String myOpportunities = '/company/opportunities';
  static String myOpportunity(String id) => '/company/opportunities/$id';
  static String myOpportunitySubmit(String id) =>
      '/company/opportunities/$id/submit';
  static String myOpportunityReturnToDraft(String id) =>
      '/company/opportunities/$id/return-to-draft';
  static String myOpportunityClose(String id) =>
      '/company/opportunities/$id/close';
  static String myOpportunityRevision(String id) =>
      '/company/opportunities/$id/revision';
  static String myOpportunityRevisionSubmit(String id) =>
      '/company/opportunities/$id/revision/submit';
  static String myOpportunityApplicants(String id) =>
      '/company/opportunities/$id/applicants';
  static const String recentApplicants = '/company/applicants/recent';
  static String applicant(String id) => '/company/applicants/$id';
  static String applicantStatus(String id) => '/company/applicants/$id/status';

  // Suppliers (B2B)
  static const String invitedSupplierRequests =
      '/company/supplier-requests/invited';
  static String supplierRequest(String id) => '/company/supplier-requests/$id';
  static String supplierRequestResponses(String id) =>
      '/company/supplier-requests/$id/responses';
  static const String supplierResponses = '/company/supplier-responses';
  static String supplierResponse(String id) =>
      '/company/supplier-responses/$id';
  static String supplierResponseStatus(String id) =>
      '/company/supplier-responses/$id/status';
  static const String events = '/events';
  static String event(String id) => '/events/$id';
  static String eventRegistration(String id) => '/events/$id/registration';
  static const String myPoints = '/me/points';
  static const String myPointsTransactions = '/me/points/transactions';
  static const String rewards = '/rewards';
  static String reward(String id) => '/rewards/$id';
  static String rewardRedeem(String id) => '/rewards/$id/redeem';

  // Support
  static const String supportTickets = '/support/tickets';
  static const String supportAttachments = '/support/attachments';
  static const String mySupportTickets = '/me/support/tickets';
  static String mySupportTicket(String id) => '/me/support/tickets/$id';
  static String mySupportTicketMessages(String id) =>
      '/me/support/tickets/$id/messages';
  static String mySupportTicketRating(String id) =>
      '/me/support/tickets/$id/rating';

  // Privacy (PDPL): a copy of my data, or deleting my account.
  static const String myDataRequests = '/me/data-requests';

  // Push notifications: this phone's Firebase token.
  static const String myDevices = '/me/devices';
  static String myDevice(String token) =>
      '$myDevices/${Uri.encodeComponent(token)}';
}
