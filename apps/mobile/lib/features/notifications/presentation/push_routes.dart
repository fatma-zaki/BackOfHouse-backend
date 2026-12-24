import '../../../app/router/app_routes.dart';
import '../../../core/push/push_messaging.dart';
import '../../auth/domain/account_type.dart';

/// The screen a tapped push opens: what the notification is about, in the
/// signed-in account's own area. Unknown targets open the notification
/// list (individuals) or the dashboard (companies).
String pushRoute(PushMessage push, AccountType account) {
  final id = push.targetId;
  if (push.targetType == 'SUPPORT_TICKET' && id != null) {
    return AppRoutes.supportTicket(id);
  }
  switch (account) {
    case AccountType.company:
      // Supplier responses point at the supplier request; every other
      // opportunity push at the company's own listing.
      if (push.targetType == 'OPPORTUNITY' && id != null) {
        return push.type.startsWith('supplier.')
            ? AppRoutes.companySupplierRequest(id)
            : AppRoutes.companyOpportunity(id);
      }
      return AppRoutes.companyHome;
    case AccountType.individual:
      return switch ((push.targetType, id)) {
        ('OPPORTUNITY', final id?) => AppRoutes.opportunity(id),
        ('EVENT', final id?) => AppRoutes.event(id),
        ('ARTICLE', final id?) => AppRoutes.article(id),
        ('REWARD', _) => AppRoutes.myPoints,
        ('PROFILE', _) => AppRoutes.profile,
        _ => AppRoutes.notifications,
      };
  }
}
