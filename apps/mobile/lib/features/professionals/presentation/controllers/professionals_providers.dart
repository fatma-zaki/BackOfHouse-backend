import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../../core/l10n/content_language.dart';
import '../../../../core/utils/paginated.dart';
import '../../data/professionals_data.dart';
import '../../domain/professional.dart';

/// The professionals directory: highlighted members first, then the rest.
class ProfessionalsDirectoryController extends PagedNotifier<Professional> {
  ProfessionalsDirectoryController(this.query);

  final ProfessionalsQuery query;

  @override
  void watchDependencies() => ref.watch(contentLanguageProvider);

  @override
  Future<Paginated<Professional>> fetchPage(PageRequest request) => ref
      .read(professionalsRepositoryProvider)
      .getProfessionals(request, query: query);
}

final professionalsDirectoryProvider = AsyncNotifierProvider.autoDispose
    .family<
      ProfessionalsDirectoryController,
      PagedState<Professional>,
      ProfessionalsQuery
    >(ProfessionalsDirectoryController.new);
