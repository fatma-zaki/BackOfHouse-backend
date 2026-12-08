import 'package:flutter/foundation.dart';

import '../../../core/media/app_image.dart';

/// Numbered points levels a member moves through as they earn points
/// ("Level 3 · 250 pts to Level 4").
///
/// A points level is a Rewards concept only: it never grants, implies or
/// displays verification, and uses its own labels (never the verification
/// level wording).
enum MemberLevel {
  newcomer(0),
  active(100),
  contributor(500),
  leader(1500);

  const MemberLevel(this.floor);

  /// Points at which this level starts.
  final int floor;

  /// 1-based number shown to members.
  int get number => index + 1;

  /// The level after this one, or `null` at the top.
  MemberLevel? get next => index + 1 < values.length ? values[index + 1] : null;

  static MemberLevel forPoints(int points) =>
      values.lastWhere((l) => points >= l.floor);
}

@immutable
class PointsSummary {
  const PointsSummary({
    required this.balance,
    required this.earnedThisMonth,
    required this.level,
    required this.levelTarget,
    required this.nextBenefitAt,
    this.totalEarned = 0,
    this.totalSpent = 0,
  });

  /// Points available to spend.
  final int balance;
  final int earnedThisMonth;
  final MemberLevel level;

  /// Points needed to reach the next level (the current balance at the
  /// top level).
  final int levelTarget;

  /// Balance at which the next reward unlocks.
  final int nextBenefitAt;

  /// Lifetime points earned and spent (spent is positive).
  final int totalEarned;
  final int totalSpent;

  int get pointsToNextLevel => (levelTarget - balance).clamp(0, levelTarget);
  int get pointsToNextBenefit =>
      (nextBenefitAt - balance).clamp(0, nextBenefitAt);
  bool get isTopLevel => level.next == null;

  /// Progress through the current level, 0–1.
  double get levelProgress {
    if (isTopLevel) return 1;
    final span = levelTarget - level.floor;
    return span <= 0 ? 1 : ((balance - level.floor) / span).clamp(0, 1);
  }
}

/// Why points were earned or spent. The UI names each kind.
enum PointsActivity {
  attendedWorkshop,

  /// Attendance at an event, verified at the venue. Registering alone
  /// earns nothing.
  attendanceVerified,
  volunteerShiftCompleted,
  profileCompletion,
  verifiedIdentity,
  followedCompany,
  redeemedReward,

  /// A correction or top-up from Back Of House, or points taken back; the
  /// transaction's detail says which.
  adjustment;

  String get wireValue => switch (this) {
    attendedWorkshop => 'ATTENDED_WORKSHOP',
    attendanceVerified => 'ATTENDANCE_VERIFIED',
    volunteerShiftCompleted => 'VOLUNTEER_SHIFT_COMPLETED',
    profileCompletion => 'PROFILE_COMPLETION',
    verifiedIdentity => 'VERIFIED_IDENTITY',
    followedCompany => 'FOLLOWED_COMPANY',
    redeemedReward => 'REDEEMED_REWARD',
    adjustment => 'ADJUSTMENT',
  };

  /// Unknown activities read as an adjustment, which shows its detail.
  static PointsActivity fromWire(String? value) => values.firstWhere(
    (a) => a.wireValue == value?.toUpperCase(),
    orElse: () => adjustment,
  );
}

enum PointsFilter { all, earned, redeemed }

@immutable
class PointsTransaction {
  const PointsTransaction({
    required this.id,
    required this.activity,
    required this.detail,
    required this.date,
    required this.points,
  });

  final String id;
  final PointsActivity activity;

  /// Context line, e.g. "Tech & Innovation in Events".
  final String detail;
  final DateTime date;

  /// Positive when earned, negative when redeemed.
  final int points;

  bool get isEarned => points >= 0;
}

enum RewardCategory {
  learn('LEARN'),
  attend('ATTEND'),
  career('CAREER'),
  community('COMMUNITY');

  const RewardCategory(this.wireValue);

  final String wireValue;

  static RewardCategory fromWire(String? value) => values.firstWhere(
    (c) => c.wireValue == value?.toUpperCase(),
    orElse: () => community,
  );
}

/// Visual family for a reward's icon.
/// [highlight] is a temporary, points-funded visibility benefit. It is not
/// verification and not a paid Featured / Promoted placement.
enum RewardKind {
  course,
  ticket,
  highlight,
  report,
  community;

  static RewardKind fromWire(String? value) => values.firstWhere(
    (k) => k.name.toUpperCase() == value?.toUpperCase(),
    orElse: () => community,
  );
}

@immutable
class Reward {
  const Reward({
    required this.id,
    required this.category,
    required this.kind,
    required this.title,
    required this.description,
    required this.cost,
    required this.benefits,
    required this.steps,
    required this.note,
    this.image,
    this.available = true,
    this.requiredLevel,
  });

  final String id;
  final RewardCategory category;
  final RewardKind kind;
  final String title;
  final String description;
  final int cost;
  final List<String> benefits;
  final List<String> steps;
  final String note;
  final AppImage? image;

  /// False for rewards announced but not yet redeemable ("Coming soon").
  final bool available;

  /// Points level (1-4) needed to redeem, or `null` for every level.
  final int? requiredLevel;
}

@immutable
class Redemption {
  const Redemption({
    required this.reward,
    required this.code,
    required this.remainingBalance,
  });

  final Reward reward;
  final String code;
  final int remainingBalance;
}
