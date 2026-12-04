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
  static const String resetPassword = '/auth/reset-password';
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

  // Content
  static const String news = '/news';
  static String newsDetail(String id) => '/news/$id';
  static const String newsCategories = '/news/categories';
  static const String companies = '/companies';
  static String company(String id) => '/companies/$id';
  static String companyFollow(String id) => '/companies/$id/follow';
  static String companyProjects(String id) => '/companies/$id/projects';
  static const String professionals = '/professionals';
  static const String discoverCounts = '/discover/counts';

  // Company workspace (company accounts)
  static const String myCompany = '/company';
  static const String myCompanyStats = '/company/stats';
  static const String myCompanyProjects = '/company/projects';
  static String myCompanyProject(String id) => '/company/projects/$id';
  static const String courses = '/courses';
  static const String events = '/events';
}
