import '../../../core/media/app_image.dart';
import '../../../core/network/api_client.dart';
import '../../../core/network/api_endpoints.dart';
import '../../../core/network/api_envelope.dart';
import '../../../core/utils/paginated.dart';
import '../domain/rewards_models.dart';
import 'rewards_data_source.dart';

/// Points and rewards over the app API (`/me/points*`, `/rewards*`).
/// Redeeming is the server's: it checks availability, level, stock and
/// balance, spends the points and issues the code.
class RewardsRemoteDataSource implements RewardsDataSource {
  const RewardsRemoteDataSource(this._api);

  final ApiClient _api;

  @override
  Future<PointsSummary> getSummary() async => pointsSummaryFromJson(
    ApiEnvelope.data(await _api.get<dynamic>(ApiEndpoints.myPoints)),
  );

  @override
  Future<Paginated<PointsTransaction>> getTransactions(
    PointsFilter filter,
    PageRequest request,
  ) async => ApiEnvelope.page(
    await _api.get<dynamic>(
      ApiEndpoints.myPointsTransactions,
      queryParameters: ApiEnvelope.pageQuery(request, {
        'filter': switch (filter) {
          PointsFilter.all => 'ALL',
          PointsFilter.earned => 'EARNED',
          PointsFilter.redeemed => 'REDEEMED',
        },
      }),
    ),
    pointsTransactionFromJson,
  );

  @override
  Future<List<Reward>> getRewards({
    RewardCategory? category,
    String query = '',
  }) async => ApiEnvelope.list(
    await _api.get<dynamic>(
      ApiEndpoints.rewards,
      queryParameters: {
        if (category != null) 'category': category.wireValue,
        if (query.trim().isNotEmpty) 'q': query.trim(),
      },
    ),
    rewardFromJson,
  );

  @override
  Future<Reward> getReward(String id) async => rewardFromJson(
    ApiEnvelope.data(await _api.get<dynamic>(ApiEndpoints.reward(id))),
  );

  @override
  Future<Redemption> redeem(String rewardId) async {
    final json = ApiEnvelope.data(
      await _api.post<dynamic>(ApiEndpoints.rewardRedeem(rewardId)),
    );
    return Redemption(
      reward: rewardFromJson(
        (json['reward'] as Map?)?.cast<String, dynamic>() ?? const {},
      ),
      code: json['code'] is String ? json['code'] as String : '',
      remainingBalance: (json['remaining_balance'] as num?)?.toInt() ?? 0,
    );
  }
}

Reward rewardFromJson(Map<String, dynamic> json) {
  List<String> strings(Object? list) => [
    if (list is List)
      for (final s in list)
        if (s is String) s,
  ];
  String text(Object? value) => value is String ? value : '';
  return Reward(
    id: json['id']?.toString() ?? '',
    category: RewardCategory.fromWire(json['category'] as String?),
    kind: RewardKind.fromWire(json['kind'] as String?),
    title: text(json['title']),
    description: text(json['description']),
    cost: (json['cost'] as num?)?.toInt() ?? 0,
    benefits: strings(json['benefits']),
    steps: strings(json['steps']),
    note: text(json['note']),
    image: AppImage.fromUrl(json['image_url'] as String?),
    available: json['available'] == true,
    requiredLevel: (json['required_level'] as num?)?.toInt(),
  );
}

PointsSummary pointsSummaryFromJson(Map<String, dynamic> json) {
  int count(String key) => (json[key] as num?)?.toInt() ?? 0;
  final number = count('level').clamp(1, MemberLevel.values.length);
  return PointsSummary(
    balance: count('balance'),
    earnedThisMonth: count('earned_this_month'),
    level: MemberLevel.values[number - 1],
    levelTarget: count('level_target'),
    nextBenefitAt: count('next_benefit_at'),
    totalEarned: count('total_earned'),
    totalSpent: count('total_spent'),
  );
}

PointsTransaction pointsTransactionFromJson(Map<String, dynamic> json) =>
    PointsTransaction(
      id: json['id']?.toString() ?? '',
      activity: PointsActivity.fromWire(json['activity'] as String?),
      detail: json['detail'] is String ? json['detail'] as String : '',
      date:
          DateTime.tryParse(json['date'] as String? ?? '')?.toLocal() ??
          DateTime.now(),
      points: (json['points'] as num?)?.toInt() ?? 0,
    );
