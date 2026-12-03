import 'package:flutter/material.dart';

import '../core/constants/app_colors.dart';
import '../core/utils/app_utils.dart';
import '../data/models/student_model.dart';
import 'student_photo_picker.dart';

const List<String> _kCommonDocumentNames = [
  'Birth Certificate',
  'Transfer Certificate (TC)',
  'Marksheet',
  'Caste Certificate',
  'Residence / Domicile',
  'Income Certificate',
  'Parent Aadhaar / ID',
];

/// Opens a dialog allowing staff to type any document name and attach a photo.
Future<StudentDocumentModel?> showStudentDocumentDialog(
  BuildContext context, {
  StudentDocumentModel? existing,
}) async {
  final nameCtrl = TextEditingController(text: existing?.name ?? '');
  String? photoPath = existing?.photoPath;
  String? errorText;

  final result = await showDialog<StudentDocumentModel>(
    context: context,
    builder: (ctx) => StatefulBuilder(
      builder: (dialogCtx, setDialogState) {
        final cs = Theme.of(dialogCtx).colorScheme;
        return AlertDialog(
          shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(18)),
          title: Row(
            children: [
              const Icon(Icons.note_add_outlined, color: AppColors.primary, size: 22),
              const SizedBox(width: 8),
              Text(
                existing == null ? 'Add Other Document' : 'Edit Document',
                style: const TextStyle(fontSize: 16, fontWeight: FontWeight.w800),
              ),
            ],
          ),
          content: SingleChildScrollView(
            child: Column(
              mainAxisSize: MainAxisSize.min,
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                TextField(
                  controller: nameCtrl,
                  textCapitalization: TextCapitalization.words,
                  decoration: InputDecoration(
                    labelText: 'Document Name *',
                    hintText: 'e.g. Birth Certificate, TC, Marksheet',
                    border: OutlineInputBorder(borderRadius: BorderRadius.circular(12)),
                    contentPadding: const EdgeInsets.symmetric(horizontal: 12, vertical: 10),
                  ),
                ),
                const SizedBox(height: 8),
                Wrap(
                  spacing: 6,
                  runSpacing: 6,
                  children: _kCommonDocumentNames.map((label) {
                    return ActionChip(
                      label: Text(label, style: const TextStyle(fontSize: 11)),
                      visualDensity: VisualDensity.compact,
                      onPressed: () {
                        nameCtrl.text = label;
                        setDialogState(() => errorText = null);
                      },
                    );
                  }).toList(),
                ),
                const SizedBox(height: 14),
                Center(
                  child: Column(
                    children: [
                      StudentPhotoPicker(
                        photoPath: photoPath,
                        size: 110,
                        borderRadius: BorderRadius.circular(12),
                        placeholderIcon: Icons.add_photo_alternate_outlined,
                        onChanged: (path) {
                          setDialogState(() {
                            photoPath = path;
                            errorText = null;
                          });
                        },
                      ),
                      const SizedBox(height: 6),
                      Text(
                        photoPath != null && photoPath!.isNotEmpty
                            ? 'Tap photo to view, crop or change'
                            : 'Tap box above to capture or upload document photo',
                        textAlign: TextAlign.center,
                        style: TextStyle(fontSize: 11, color: cs.onSurfaceVariant),
                      ),
                    ],
                  ),
                ),
                if (errorText != null) ...[
                  const SizedBox(height: 8),
                  Text(
                    errorText!,
                    style: const TextStyle(color: AppColors.error, fontSize: 12, fontWeight: FontWeight.w600),
                  ),
                ],
              ],
            ),
          ),
          actions: [
            TextButton(
              onPressed: () => Navigator.pop(dialogCtx),
              child: const Text('Cancel'),
            ),
            ElevatedButton(
              style: ElevatedButton.styleFrom(
                backgroundColor: AppColors.primary,
                foregroundColor: Colors.white,
                shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(10)),
              ),
              onPressed: () {
                final cleanName = nameCtrl.text.trim();
                final cleanPhoto = (photoPath ?? '').trim();
                if (cleanName.isEmpty) {
                  setDialogState(() => errorText = 'Please enter a document name.');
                  return;
                }
                if (cleanPhoto.isEmpty) {
                  setDialogState(() => errorText = 'Please attach a document photo.');
                  return;
                }
                Navigator.pop(
                  dialogCtx,
                  StudentDocumentModel(
                    id: existing?.id.isNotEmpty == true
                        ? existing!.id
                        : 'doc_${DateTime.now().millisecondsSinceEpoch}',
                    name: cleanName,
                    photoPath: cleanPhoto,
                    addedAt: existing?.addedAt.isNotEmpty == true
                        ? existing!.addedAt
                        : DateTime.now().toIso8601String(),
                  ),
                );
              },
              child: Text(existing == null ? 'Add Document' : 'Save'),
            ),
          ],
        );
      },
    ),
  );
  nameCtrl.dispose();
  return result;
}

/// Reusable editor/viewer section for unlimited custom student documents.
class StudentDocumentsEditor extends StatelessWidget {
  final List<StudentDocumentModel> documents;
  final ValueChanged<List<StudentDocumentModel>> onChanged;
  final ValueChanged<StudentDocumentModel>? onPreview;

  const StudentDocumentsEditor({
    super.key,
    required this.documents,
    required this.onChanged,
    this.onPreview,
  });

  Future<void> _handleAdd(BuildContext context) async {
    final doc = await showStudentDocumentDialog(context);
    if (doc != null) {
      onChanged([...documents, doc]);
    }
  }

  Future<void> _handleEdit(BuildContext context, int index) async {
    final updated = await showStudentDocumentDialog(context, existing: documents[index]);
    if (updated != null) {
      final next = [...documents];
      next[index] = updated;
      onChanged(next);
    }
  }

  void _handleDelete(int index) {
    final next = [...documents]..removeAt(index);
    onChanged(next);
  }

  @override
  Widget build(BuildContext context) {
    final cs = Theme.of(context).colorScheme;
    return Container(
      padding: const EdgeInsets.all(12),
      decoration: BoxDecoration(
        color: cs.surfaceContainerHighest.withValues(alpha: 0.35),
        borderRadius: BorderRadius.circular(12),
        border: Border.all(color: cs.outlineVariant),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              const Icon(Icons.folder_copy_outlined, size: 18, color: AppColors.primary),
              const SizedBox(width: 8),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      'Other Documents (${documents.length})',
                      style: TextStyle(fontWeight: FontWeight.bold, fontSize: 13, color: cs.onSurface),
                    ),
                    Text(
                      'Add Birth Certificate, TC, Marksheet, or any custom document',
                      style: TextStyle(fontSize: 10.5, color: cs.onSurfaceVariant),
                    ),
                  ],
                ),
              ),
              TextButton.icon(
                onPressed: () => _handleAdd(context),
                icon: const Icon(Icons.add_circle_outline, size: 17),
                label: const Text('Add Doc', style: TextStyle(fontWeight: FontWeight.bold, fontSize: 12)),
              ),
            ],
          ),
          if (documents.isNotEmpty) ...[
            const SizedBox(height: 8),
            ...List.generate(documents.length, (i) {
              final doc = documents[i];
              return Container(
                margin: const EdgeInsets.only(top: 8),
                padding: const EdgeInsets.all(8),
                decoration: BoxDecoration(
                  color: cs.surface,
                  borderRadius: BorderRadius.circular(10),
                  border: Border.all(color: cs.outlineVariant.withValues(alpha: 0.7)),
                ),
                child: Row(
                  children: [
                    GestureDetector(
                      onTap: () {
                        if (onPreview != null) {
                          onPreview!(doc);
                        } else {
                          Navigator.of(context).push(
                            PageRouteBuilder(
                              opaque: false,
                              barrierColor: Colors.black87,
                              pageBuilder: (_, __, ___) => FullPhotoViewer(path: doc.photoPath),
                            ),
                          );
                        }
                      },
                      child: ClipRRect(
                        borderRadius: BorderRadius.circular(8),
                        child: SizedBox(
                          width: 54,
                          height: 44,
                          child: AppUtils.buildAppImageWidget(
                            doc.photoPath,
                            width: 54,
                            height: 44,
                            fit: BoxFit.cover,
                            placeholder: const Icon(Icons.description_outlined, size: 22),
                          ),
                        ),
                      ),
                    ),
                    const SizedBox(width: 10),
                    Expanded(
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Text(
                            doc.name,
                            style: TextStyle(fontWeight: FontWeight.w700, fontSize: 12.5, color: cs.onSurface),
                            maxLines: 1,
                            overflow: TextOverflow.ellipsis,
                          ),
                          Text(
                            'Tap photo to view full size',
                            style: TextStyle(fontSize: 10, color: cs.onSurfaceVariant),
                          ),
                        ],
                      ),
                    ),
                    IconButton(
                      icon: const Icon(Icons.edit_outlined, size: 18, color: AppColors.primary),
                      tooltip: 'Edit Document',
                      onPressed: () => _handleEdit(context, i),
                    ),
                    IconButton(
                      icon: const Icon(Icons.delete_outline, size: 18, color: AppColors.error),
                      tooltip: 'Remove Document',
                      onPressed: () => _handleDelete(i),
                    ),
                  ],
                ),
              );
            }),
          ],
        ],
      ),
    );
  }
}
