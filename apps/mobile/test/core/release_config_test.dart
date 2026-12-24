import 'package:backofhouse/core/config/app_config.dart';
import 'package:backofhouse/core/config/app_environment.dart';
import 'package:backofhouse/core/constants/app_icons.dart';
import 'package:backofhouse/core/firebase/firebase_setup.dart';
import 'package:backofhouse/core/network/api_exception.dart';
import 'package:backofhouse/core/network/request_log_interceptor.dart';
import 'package:backofhouse/core/observability/crash_reporting.dart';
import 'package:backofhouse/core/widgets/feedback/boh_state_views.dart';
import 'package:dio/dio.dart';
import 'package:flutter/foundation.dart';
import 'package:flutter_test/flutter_test.dart';

import '../helpers/fake_backend.dart';
import '../helpers/test_app.dart';

void main() {
  group('AppConfig', () {
    test('mock data is only ever served in dev', () {
      for (final env in AppEnvironment.values) {
        expect(
          AppConfig.resolveMockData(requested: true, environment: env),
          env == AppEnvironment.dev,
          reason: env.name,
        );
        expect(
          AppConfig.resolveMockData(requested: false, environment: env),
          isFalse,
        );
      }
    });

    test('network logging is never on in production', () {
      expect(
        AppConfig.resolveNetworkLogging(
          requested: true,
          environment: AppEnvironment.prod,
        ),
        isFalse,
      );
      expect(
        AppConfig.resolveNetworkLogging(
          requested: true,
          environment: AppEnvironment.staging,
        ),
        isTrue,
      );
      expect(
        AppConfig.resolveNetworkLogging(
          requested: false,
          environment: AppEnvironment.dev,
        ),
        isFalse,
      );
    });
  });

  group('RequestLogInterceptor', () {
    late List<String> lines;
    late Dio dio;

    setUp(() {
      lines = [];
      dio = Dio(
        BaseOptions(
          baseUrl: 'https://api.test/v1',
          validateStatus: (s) => s != null && s < 400,
        ),
      )..interceptors.add(RequestLogInterceptor(log: lines.add));
    });

    test('logs method, path and status but no body or query', () async {
      dio.httpClientAdapter = FakeBackend(
        (_) => (status: 200, body: {'access_token': 'secret-token'}),
      );
      await dio.post<Object?>(
        '/auth/login',
        data: {'email': 'a@b.c', 'password': 'hunter2'},
        queryParameters: {'code': '123456'},
      );

      expect(lines, hasLength(1));
      expect(lines.single, startsWith('[api] 200 POST /v1/auth/login'));
      for (final secret in ['hunter2', 'a@b.c', 'secret-token', '123456']) {
        expect(lines.single, isNot(contains(secret)));
      }
    });

    test('a failure logs the error code and trace id only', () async {
      dio.httpClientAdapter = FakeBackend(
        (_) => (
          status: 409,
          body: {
            'code': 'ALREADY_APPLIED',
            'message': 'You applied to jane@example.com',
            'trace_id': 'req-42',
          },
        ),
      );
      await expectLater(
        dio.post<Object?>('/opportunities/x/applications'),
        throwsA(isA<DioException>()),
      );

      expect(
        lines.single,
        contains('409 POST /v1/opportunities/x/applications'),
      );
      expect(lines.single, contains('code=ALREADY_APPLIED'));
      expect(lines.single, contains('trace=req-42'));
      expect(lines.single, isNot(contains('jane@example.com')));
    });
  });

  group('BOHErrorState', () {
    testWidgets('no connection reads as offline', (tester) async {
      await pumpBoh(
        tester,
        const BOHErrorState(
          error: ApiException(type: ApiErrorType.noConnection),
        ),
      );
      expect(find.text("You're offline"), findsOneWidget);
      expect(find.byIcon(AppIcons.offline), findsOneWidget);
    });

    testWidgets('other failures keep the generic title', (tester) async {
      await pumpBoh(
        tester,
        const BOHErrorState(error: ApiException(type: ApiErrorType.server)),
      );
      expect(find.text('Something went off cue'), findsOneWidget);
      expect(find.byIcon(AppIcons.error), findsOneWidget);
    });
  });

  group('CrashReporting', () {
    test(
      'reports only from staging and prod builds with Firebase settings',
      () {
        for (final env in AppEnvironment.values) {
          expect(
            CrashReporting.shouldReport(environment: env, configured: true),
            !env.isDev,
            reason: env.name,
          );
          expect(
            CrashReporting.shouldReport(environment: env, configured: false),
            isFalse,
            reason: env.name,
          );
        }
      },
    );

    test('a build without Firebase settings has none for any platform', () {
      for (final platform in TargetPlatform.values) {
        expect(FirebaseConfig.forPlatform(platform), isNull);
      }
    });

    test('tests never turn reporting on', () {
      expect(CrashReporting.enabled, isFalse);
      CrashReporting.setUser('u1');
    });
  });
}
