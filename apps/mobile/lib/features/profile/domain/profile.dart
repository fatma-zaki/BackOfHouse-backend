import 'package:flutter/foundation.dart';

import '../../../core/media/app_image.dart';
import '../../applications/domain/application.dart' show ContactPrivacy;
import 'profile_status.dart';

@immutable
class Experience {
  const Experience({
    required this.id,
    required this.role,
    required this.company,
    required this.start,
    this.end,
  });

  final String id;
  final String role;
  final String company;
  final DateTime start;

  /// `null` while the role is current.
  final DateTime? end;

  bool get isCurrent => end == null;
}

@immutable
/// A project on an individual's portfolio. (Company portfolios use
/// `CompanyProject`.)
class ProfileProject {
  const ProfileProject({
    required this.id,
    required this.year,
    required this.category,
    required this.title,
    required this.role,
    this.image,
  });

  final String id;
  final int year;
  final String category;
  final String title;

  /// e.g. "Lead Producer · 120k attendees".
  final String role;
  final AppImage? image;
}

@immutable
class ProfileBadge {
  const ProfileBadge({
    required this.title,
    required this.issuer,
    this.premium = false,
  });

  final String title;
  final String issuer;

  /// Gold treatment — formal certifications and honours.
  final bool premium;
}

@immutable
class Profile {
  const Profile({
    required this.name,
    required this.headline,
    required this.company,
    required this.city,
    required this.industry,
    required this.about,
    required this.experience,
    required this.skills,
    required this.visibilityScore,
    required this.verificationLevel,
    required this.availability,
    required this.projects,
    required this.badges,
    required this.yearsExperience,
    required this.attendancePoints,
    required this.eventsAttended,
    this.status = ProfileStatus.professional,
    this.avatar,
    this.verified = false,
    this.interests = const {},
    this.contactPrivacy = const ContactPrivacy(),
  });

  final String name;
  final String headline;
  final String company;
  final String city;
  final String industry;
  final String about;
  final List<Experience> experience;
  final List<String> skills;

  /// Profile completeness and engagement, 0–100.
  final int visibilityScore;

  /// Verification state only; points and paid visibility never change it.
  final int verificationLevel;
  final ProfileStatus status;

  /// e.g. "Available for Q3/Q4 cultural projects".
  final String availability;
  final List<ProfileProject> projects;
  final List<ProfileBadge> badges;
  final int yearsExperience;

  /// Points from verified check-ins at accredited events.
  final int attendancePoints;
  final int eventsAttended;
  final AppImage? avatar;
  final bool verified;

  /// Topics the member follows.
  final Set<ProfileInterest> interests;

  /// What companies may see from the Contact stage on. Shares nothing by
  /// default.
  final ContactPrivacy contactPrivacy;

  /// First name, for greetings.
  String get firstName => name.trim().split(RegExp(r'\s+')).first;
}

/// Topics a member can follow.
enum ProfileInterest {
  techInnovation('TECH_INNOVATION'),
  marketing('MARKETING'),
  design('DESIGN'),
  business('BUSINESS'),
  networking('NETWORKING'),
  production('PRODUCTION');

  const ProfileInterest(this.wireValue);

  /// Value exchanged with the API.
  final String wireValue;

  /// `null` for a value this build does not know, so it is skipped.
  static ProfileInterest? fromWire(String? value) {
    for (final i in values) {
      if (i.wireValue == value) return i;
    }
    return null;
  }
}

/// What an individual edits on their profile.
@immutable
class ProfileDraft {
  const ProfileDraft({
    required this.name,
    required this.headline,
    required this.city,
    required this.about,
    required this.status,
    required this.interests,
    required this.contactPrivacy,
  });

  factory ProfileDraft.of(Profile p) => ProfileDraft(
    name: p.name,
    headline: p.headline,
    city: p.city,
    about: p.about,
    status: p.status,
    interests: p.interests,
    contactPrivacy: p.contactPrivacy,
  );

  final String name;
  final String headline;
  final String city;
  final String about;

  /// Student status decides co-op eligibility; the data layer re-evaluates
  /// eligibility from it.
  final ProfileStatus status;
  final Set<ProfileInterest> interests;
  final ContactPrivacy contactPrivacy;

  static const int aboutMaxLength = 600;

  List<ProfileDraftIssue> validate() => [
    if (name.trim().length < 2) ProfileDraftIssue.nameRequired,
    if (about.trim().length > aboutMaxLength) ProfileDraftIssue.aboutTooLong,
  ];
}

enum ProfileDraftIssue { nameRequired, aboutTooLong }

/// A work history entry as the member enters it.
@immutable
class ExperienceInput {
  const ExperienceInput({
    required this.role,
    required this.company,
    required this.start,
    this.end,
  });

  final String role;
  final String company;
  final DateTime start;

  /// `null` while the role is current.
  final DateTime? end;
}

/// A portfolio project as the member enters it. Images arrive with uploads.
@immutable
class ProfileProjectInput {
  const ProfileProjectInput({
    required this.year,
    required this.category,
    required this.title,
    required this.role,
  });

  final int year;
  final String category;
  final String title;
  final String role;
}

abstract interface class ProfileRepository {
  Future<Profile> getMyProfile();

  Future<Profile> updateProfile(ProfileDraft draft);

  Future<Experience> addExperience(ExperienceInput input);

  /// Replaces the whole entry.
  Future<Experience> updateExperience(String id, ExperienceInput input);

  Future<void> deleteExperience(String id);

  Future<ProfileProject> addProject(ProfileProjectInput input);

  /// Replaces the whole project.
  Future<ProfileProject> updateProject(String id, ProfileProjectInput input);

  Future<void> deleteProject(String id);

  /// Replaces the skills with [craftIds] (`crafts` ids from the taxonomy), in
  /// display order; an empty list clears them. Returns the updated profile.
  Future<Profile> setSkills(List<String> craftIds);
}
