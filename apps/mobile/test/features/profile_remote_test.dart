import 'package:backofhouse/features/applications/domain/application.dart'
    show ContactPrivacy;
import 'package:backofhouse/features/profile/data/profile_data.dart';
import 'package:backofhouse/features/profile/domain/profile.dart';
import 'package:backofhouse/features/profile/domain/profile_status.dart';
import 'package:flutter_test/flutter_test.dart';

import '../helpers/fake_backend.dart';

/// A full `Profile` as the contract shapes it.
const _profile = {
  'name': 'Sara Ahmed',
  'headline': 'Stage Manager',
  'company': 'StagePro',
  'city': 'Riyadh',
  'industry': 'Concerts',
  'about': 'Ten years backstage.',
  'profile_status': 'STUDENT',
  'avatar_url': 'https://cdn.test/a.jpg',
  'verified': true,
  'verification_level': 2,
  'visibility_score': 82,
  'availability': 'Available for Q4',
  'years_experience': 6,
  'events_attended': 3,
  'attendance_points': 45,
  'experience': [
    {
      'id': 'e1',
      'role': 'Stage Manager',
      'company': 'StagePro',
      'start': '2022-03-01',
      'end': null,
    },
    {
      'id': 'e2',
      'role': 'Assistant',
      'company': 'Al-Alamia',
      'start': '2018-01-01',
      'end': '2022-02-28',
    },
  ],
  'projects': [
    {
      'id': 'p1',
      'year': 2024,
      'category': 'Concerts',
      'title': 'Noor Riyadh',
      'role': 'Lead Producer',
      'image_url': null,
    },
  ],
  'skills': ['Lighting', 'Rigging'],
  'badges': [
    {'title': 'Certified', 'issuer': 'GEA', 'premium': true},
  ],
  'interests': ['PRODUCTION', 'DESIGN', 'SOMETHING_NEW'],
  'contact_privacy': {'share_email': true, 'share_phone': false},
};

ProfileRemoteDataSource _source(FakeBackend backend) =>
    ProfileRemoteDataSource(fakeApiClient(backend));

void main() {
  test('reads the full profile', () async {
    final backend = FakeBackend.data(_profile);
    final p = await _source(backend).getMyProfile();

    expect(backend.last.path, '/me/profile');
    expect(p.name, 'Sara Ahmed');
    expect(p.status, ProfileStatus.student);
    expect(p.verified, isTrue);
    expect(p.verificationLevel, 2);
    expect(p.avatar, isNotNull);
    expect(p.experience.first.isCurrent, isTrue);
    expect(p.experience.last.end, DateTime(2022, 2, 28));
    expect(p.projects.single.image, isNull);
    expect(p.skills, ['Lighting', 'Rigging']);
    expect(p.badges.single.premium, isTrue);
    expect(p.interests, {
      ProfileInterest.production,
      ProfileInterest.design,
    }, reason: 'unknown interests are skipped, not fatal');
    expect(p.contactPrivacy.shareEmail, isTrue);
    expect(p.contactPrivacy.sharePhone, isFalse);
  });

  test('a new account with optional fields absent still parses', () async {
    final p = await _source(
      FakeBackend.data({
        'name': 'New Member',
        'headline': '',
        'city': '',
        'about': '',
        'profile_status': 'PROFESSIONAL',
        'avatar_url': null,
        'verified': false,
        'verification_level': 0,
        'experience': <Object>[],
        'projects': <Object>[],
        'skills': <Object>[],
        'interests': <Object>[],
        'contact_privacy': {'share_email': false, 'share_phone': false},
      }),
    ).getMyProfile();

    expect(p.company, '');
    expect(p.visibilityScore, 0);
    expect(p.badges, isEmpty);
    expect(p.contactPrivacy.shareEmail, isFalse);
  });

  test('saves the whole editable set as ProfileUpdate', () async {
    final backend = FakeBackend.data(_profile);
    await _source(backend).updateProfile(
      const ProfileDraft(
        name: '  Sara Ahmed ',
        headline: 'Stage Manager',
        city: 'Riyadh',
        about: 'Ten years backstage.',
        status: ProfileStatus.student,
        interests: {ProfileInterest.techInnovation},
        contactPrivacy: ContactPrivacy(sharePhone: true),
      ),
    );

    expect(backend.last.method, 'PATCH');
    expect(backend.last.path, '/me/profile');
    expect(backend.last.data, {
      'name': 'Sara Ahmed',
      'headline': 'Stage Manager',
      'city': 'Riyadh',
      'about': 'Ten years backstage.',
      'profile_status': 'STUDENT',
      'interests': ['TECH_INNOVATION'],
      'contact_privacy': {'share_email': false, 'share_phone': true},
    });
  });

  test(
    'experience: dates go out as YYYY-MM-DD, null end while current',
    () async {
      final backend = FakeBackend(
        (o) => o.method == 'DELETE'
            ? (status: 204, body: null)
            : (
                status: o.method == 'POST' ? 201 : 200,
                body: {
                  'data': {
                    'id': 'e9',
                    'role': 'Lead',
                    'company': 'X',
                    'start': '2024-05-01',
                    'end': null,
                  },
                },
              ),
      );
      final source = _source(backend);
      final input = ExperienceInput(
        role: ' Lead ',
        company: 'X',
        start: DateTime(2024, 5, 1),
      );

      final added = await source.addExperience(input);
      expect(added.id, 'e9');
      expect(backend.last.method, 'POST');
      expect(backend.last.path, '/me/experience');
      expect(backend.last.data, {
        'role': 'Lead',
        'company': 'X',
        'start': '2024-05-01',
        'end': null,
      });

      await source.updateExperience(
        'e9',
        ExperienceInput(
          role: 'Lead',
          company: 'X',
          start: DateTime(2024, 5, 1),
          end: DateTime(2025, 1, 31),
        ),
      );
      expect(backend.last.method, 'PATCH');
      expect(backend.last.path, '/me/experience/e9');
      expect((backend.last.data as Map)['end'], '2025-01-31');

      await source.deleteExperience('e9');
      expect(backend.last.method, 'DELETE');
      expect(backend.last.path, '/me/experience/e9');
    },
  );

  test('projects and skills use their endpoints', () async {
    final backend = FakeBackend(
      (o) => switch (o.path) {
        '/me/skills' => (status: 200, body: {'data': _profile}),
        _ when o.method == 'DELETE' => (status: 204, body: null),
        _ => (
          status: 200,
          body: {
            'data': {
              'id': 'p2',
              'year': 2025,
              'category': 'Expo',
              'title': 'LEAP',
              'role': 'Producer',
            },
          },
        ),
      },
    );
    final source = _source(backend);
    const input = ProfileProjectInput(
      year: 2025,
      category: 'Expo',
      title: 'LEAP',
      role: 'Producer',
    );

    expect((await source.addProject(input)).title, 'LEAP');
    expect(backend.last.path, '/me/projects');
    expect(backend.last.data, {
      'year': 2025,
      'category': 'Expo',
      'title': 'LEAP',
      'role': 'Producer',
    });

    await source.updateProject('p2', input);
    expect(backend.last.path, '/me/projects/p2');
    await source.deleteProject('p2');
    expect(backend.last.method, 'DELETE');

    final profile = await source.setSkills(['k1', 'k2']);
    expect(backend.last.method, 'PUT');
    expect(backend.last.data, {
      'skill_ids': ['k1', 'k2'],
    });
    expect(profile.skills, ['Lighting', 'Rigging']);
  });

  test('the mock keeps section edits in API order', () async {
    final mock = ProfileMockDataSource(
      user: null,
      language: () => 'en',
      latency: Duration.zero,
      edits: ProfileEditsStore(),
      craftNames: () async => {'k1': 'Lighting'},
    );

    await mock.addExperience(
      ExperienceInput(role: 'Now', company: 'A', start: DateTime(2010)),
    );
    final old = await mock.addExperience(
      ExperienceInput(
        role: 'Old',
        company: 'B',
        start: DateTime(2001),
        end: DateTime(2002),
      ),
    );
    await mock.deleteExperience(old.id);
    await mock.addProject(
      const ProfileProjectInput(
        year: 2030,
        category: 'C',
        title: 'Future',
        role: 'R',
      ),
    );
    final profile = await mock.setSkills(['k1', 'unknown']);

    expect(profile.experience.where((e) => e.isCurrent).first.role, isNotEmpty);
    expect(profile.experience.any((e) => e.role == 'Old'), isFalse);
    expect(profile.projects.first.title, 'Future');
    expect(profile.skills, ['Lighting', 'unknown']);
  });
}
