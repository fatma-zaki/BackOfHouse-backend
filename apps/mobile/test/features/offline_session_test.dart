import 'dart:convert';

import 'package:backofhouse/core/media/app_image.dart';
import 'package:backofhouse/core/network/api_exception.dart';
import 'package:backofhouse/core/storage/token_storage.dart';
import 'package:backofhouse/features/auth/data/auth_mock_data_source.dart';
import 'package:backofhouse/features/auth/data/auth_repository_impl.dart';
import 'package:backofhouse/features/auth/domain/account_type.dart';
import 'package:backofhouse/features/auth/domain/app_user.dart';
import 'package:backofhouse/features/auth/presentation/controllers/auth_controller.dart';
import 'package:backofhouse/features/companies/domain/company.dart';
import 'package:backofhouse/features/companies/domain/company_capability.dart';
import 'package:backofhouse/features/companies/domain/company_membership.dart';
import 'package:backofhouse/features/companies/domain/company_type.dart';
import 'package:backofhouse/features/profile/domain/profile_status.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';

import '../helpers/fake_backend.dart';

const _sara = AppUser(
  id: 'u1',
  fullName: 'Sara Ahmed',
  email: 'sara@example.com',
  accountType: AccountType.individual,
  profileStatus: ProfileStatus.student,
  phone: '+966501234567',
  avatar: AppImage.network('https://cdn.test/sara.jpg'),
  headline: 'Stage Manager',
  isVerified: true,
);

const _offline = ApiException(type: ApiErrorType.noConnection);

/// Answers `currentUser` with whatever [next] returns or throws.
class _Source extends AuthMockDataSource {
  _Source() : super(latency: Duration.zero);

  AppUser Function() next = () => _sara;

  @override
  Future<AppUser> currentUser() async => next();
}

ProviderContainer _container(MemoryTokens tokens, _Source source) {
  final container = ProviderContainer(
    overrides: [
      tokenStorageProvider.overrideWithValue(tokens),
      authDataSourceProvider.overrideWithValue(source),
    ],
  );
  addTearDown(container.dispose);
  return container;
}

MemoryTokens _signedIn({AppUser? cached}) => MemoryTokens()
  ..access = 'access'
  ..refresh = 'refresh'
  ..sessionUser = cached == null ? null : jsonEncode(cached.toJson());

void main() {
  TestWidgetsFlutterBinding.ensureInitialized();

  group('AppUser JSON', () {
    test('an individual round-trips', () {
      final copy = AppUser.fromJson(_sara.toJson());
      expect(copy.id, 'u1');
      expect(copy.fullName, 'Sara Ahmed');
      expect(copy.profileStatus, ProfileStatus.student);
      expect(copy.avatar, _sara.avatar);
      expect(copy.headline, 'Stage Manager');
      expect(copy.isVerified, isTrue);
      expect(copy.membership, isNull);
    });

    test('a company account keeps its membership and capabilities', () {
      const owner = AppUser(
        id: 'u2',
        fullName: 'Omar',
        email: 'omar@acme.test',
        accountType: AccountType.company,
        membership: CompanyMembership(
          company: CompanySummary(
            id: 'c1',
            name: 'Acme Events',
            type: CompanyType.supplier,
            verified: true,
            capabilities: {CompanyCapability.createSupplierRequest},
          ),
          role: CompanyRole.owner,
        ),
      );
      final copy = AppUser.fromJson(
        jsonDecode(jsonEncode(owner.toJson())) as Map<String, dynamic>,
      );
      expect(copy.accountType, AccountType.company);
      expect(copy.company?.id, 'c1');
      expect(copy.company?.type, CompanyType.supplier);
      expect(copy.company?.verified, isTrue);
      expect(copy.company?.capabilities, {
        CompanyCapability.createSupplierRequest,
      });
    });
  });

  group('offline session', () {
    test('a successful restore saves the user on the device', () async {
      final tokens = _signedIn();
      final container = _container(tokens, _Source());

      expect(await container.read(authControllerProvider.future), isNotNull);
      expect(tokens.sessionUser, contains('Sara Ahmed'));
    });

    test('offline with a saved session opens with the saved user', () async {
      final tokens = _signedIn(cached: _sara);
      final source = _Source()..next = () => throw _offline;
      final container = _container(tokens, source);

      final user = await container.read(authControllerProvider.future);
      expect(user?.id, 'u1');
      expect(user?.headline, 'Stage Manager');
    });

    test('a timeout counts as offline', () async {
      final tokens = _signedIn(cached: _sara);
      final source = _Source()
        ..next = () => throw const ApiException(type: ApiErrorType.timeout);
      final container = _container(tokens, source);

      expect(await container.read(authControllerProvider.future), isNotNull);
    });

    test('offline with no saved user starts signed out', () async {
      final source = _Source()..next = () => throw _offline;
      final container = _container(_signedIn(), source);

      expect(await container.read(authControllerProvider.future), isNull);
    });

    test('a saved user without tokens is never used', () async {
      final tokens = MemoryTokens()..sessionUser = jsonEncode(_sara.toJson());
      final source = _Source()..next = () => throw _offline;
      final container = _container(tokens, source);

      expect(await container.read(authControllerProvider.future), isNull);
    });

    test('a server error does not fall back to the saved user', () async {
      final source = _Source()
        ..next = () => throw const ApiException(type: ApiErrorType.server);
      final container = _container(_signedIn(cached: _sara), source);

      expect(await container.read(authControllerProvider.future), isNull);
    });

    test('a corrupt cache is ignored', () async {
      final tokens = _signedIn()..sessionUser = '{not json';
      final source = _Source()..next = () => throw _offline;
      final container = _container(tokens, source);

      expect(await container.read(authControllerProvider.future), isNull);
    });

    test('back online, the session is refreshed from the server', () async {
      final source = _Source()..next = () => throw _offline;
      final container = _container(_signedIn(cached: _sara), source);
      await container.read(authControllerProvider.future);
      final controller = container.read(authControllerProvider.notifier);

      // Still offline: keeps the saved user.
      await controller.revalidate();
      expect(container.read(authControllerProvider).value?.id, 'u1');

      source.next = () => const AppUser(
        id: 'u1',
        fullName: 'Sara A.',
        email: 'sara@example.com',
        accountType: AccountType.individual,
      );
      await controller.revalidate();
      expect(container.read(authControllerProvider).value?.fullName, 'Sara A.');
    });

    test('back online, a rejected session signs out', () async {
      final source = _Source()..next = () => throw _offline;
      final container = _container(_signedIn(cached: _sara), source);
      await container.read(authControllerProvider.future);

      source.next = () => throw const ApiException(
        type: ApiErrorType.unauthorized,
        statusCode: 401,
      );
      await container.read(authControllerProvider.notifier).revalidate();
      expect(container.read(authControllerProvider).value, isNull);
    });

    test('signing out removes the saved user', () async {
      final tokens = _signedIn(cached: _sara);
      final container = _container(tokens, _Source());
      await container.read(authControllerProvider.future);

      await container.read(authControllerProvider.notifier).logout();
      expect(tokens.sessionUser, isNull);
      expect(tokens.access, isNull);
    });
  });
}
