import '../../../core/network/api_exception.dart';
import 'account_details.dart';
import 'app_user.dart';

/// Session operations as the app sees them. Implementations decide where the
/// data comes from; callers cannot tell a mock from the API.
abstract interface class AuthRepository {
  /// The current user, or `null` when there is no usable session. Throws
  /// [ApiException] when the server cannot be reached.
  Future<AppUser?> restoreSession();

  /// The user saved with the session on this device, or `null`. Used to
  /// open the app while offline; it may be out of date.
  Future<AppUser?> cachedUser();

  /// Saves a locally edited user, so an offline start shows the edit.
  Future<void> rememberUser(AppUser user);

  Future<AppUser> login({
    required String email,
    required String password,
    bool rememberMe = true,
  });

  Future<AppUser> register({
    required String fullName,
    required String email,
    required String phone,
    required String password,
    required AccountDetails account,
  });

  Future<void> requestPasswordReset(String email);

  /// Sends a one-time sign-in code by SMS.
  Future<void> requestPhoneCode(String phone);

  /// Signs in with a one-time code; reaches the same account as email or
  /// Google sign-in.
  Future<AppUser> verifyPhoneCode({
    required String phone,
    required String code,
  });

  Future<void> logout();
}
