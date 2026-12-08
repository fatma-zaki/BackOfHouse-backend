import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../core/config/app_config.dart';
import '../../../core/data/mock_support.dart';
import '../../../core/l10n/content_language.dart';
import '../../../core/network/api_client.dart';
import '../../../core/utils/paginated.dart';
import '../../auth/presentation/controllers/auth_controller.dart';
import '../domain/rewards_models.dart';
import '../domain/rewards_repository.dart';
import 'rewards_data_source.dart';
import 'rewards_mock_data_source.dart';
import 'rewards_remote_data_source.dart';

class RewardsRepositoryImpl implements RewardsRepository {
  const RewardsRepositoryImpl(this._source);

  final RewardsDataSource _source;

  @override
  Future<PointsSummary> getSummary() => _source.getSummary();

  @override
  Future<Paginated<PointsTransaction>> getTransactions(
    PointsFilter filter,
    PageRequest request,
  ) => _source.getTransactions(filter, request);

  @override
  Future<List<Reward>> getRewards({
    RewardCategory? category,
    String query = '',
  }) => _source.getRewards(category: category, query: query);

  @override
  Future<Reward> getReward(String id) => _source.getReward(id);

  @override
  Future<Redemption> redeem(String rewardId) => _source.redeem(rewardId);
}

/// Kept alive for the session so the in-memory balance survives navigation.
final rewardsDataSourceProvider = Provider<RewardsDataSource>((ref) {
  final mock = RewardsMockDataSource(
    language: () => ref.read(contentLanguageProvider),
    latency: ref.watch(mockLatencyProvider),
  );
  if (AppConfig.useMockData) return mock;
  // The balance is per account; rebuilt when another one signs in.
  ref.watch(authControllerProvider.select((s) => s.value?.id));
  return RewardsRemoteDataSource(ref.watch(apiClientProvider), catalogue: mock);
});

final rewardsRepositoryProvider = Provider<RewardsRepository>(
  (ref) => RewardsRepositoryImpl(ref.watch(rewardsDataSourceProvider)),
);
