import '../../../core/network/api_client.dart';
import '../../../core/network/api_endpoints.dart';
import '../../../core/network/api_envelope.dart';
import '../../../core/network/api_exception.dart';
import '../../../core/utils/paginated.dart';
import '../domain/rewards_models.dart';
import 'rewards_data_source.dart';

/// Points over the app API (`/me/points`, `/me/points/transactions`).
///
/// The reward catalogue has no endpoint yet: it is browsed from
/// [catalogue] (the sample data) and redeeming is refused, so no member
/// ever spends points the server does not know about.
class RewardsRemoteDataSource implements RewardsDataSource {
  const RewardsRemoteDataSource(this._api, {required this.catalogue});

  final ApiClient _api;

  /// Source of the reward catalogue until the rewards API ships.
  final RewardsDataSource catalogue;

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
  }) => catalogue.getRewards(category: category, query: query);

  @override
  Future<Reward> getReward(String id) => catalogue.getReward(id);

  @override
  Future<Redemption> redeem(String rewardId) async => throw const ApiException(
    type: ApiErrorType.unknown,
    serverMessage: 'Redeeming rewards is not on the API yet',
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
