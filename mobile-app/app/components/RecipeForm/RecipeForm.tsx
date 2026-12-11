import React, { forwardRef, useEffect, useImperativeHandle, useMemo, useState } from 'react';
import {
  View,
  Text,
  TextInput,
  Pressable,
  Alert,
  ActivityIndicator,
} from 'react-native';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useTagsApi } from 'api/tags';
import type { IngredientIn, RecipeIn, TagOut, IngredientOut, RecipeOut, CategoryOut } from 'types/types';
import type { RootStackParamList } from 'App';
import IngredientModal from '@app/components/IngredientModal/IngredientModal';
import { s } from './RecipeForm.styles';
import { colors } from '@app/styles/colors';

type RecipeFormInitial = Partial<RecipeOut> & { tags?: TagOut[] };

type IngredientSelection = {
  selectedIds: Set<string>;
  onToggle: (id: string) => void;
};

export type RecipeFormHandle = {
  submit: () => void;
};

type Props = {
  initial?: Partial<RecipeFormInitial>;
  submitLabel?: string;
  onSubmit?: (recipe: RecipeIn) => Promise<void> | void;
  onCanSaveChange?: (canSave: boolean) => void;
  hideSubmitButton?: boolean;
  selectIngredients?: IngredientSelection;
  ingredientsReadOnly?: boolean;
  mode?: 'full' | 'ingredients-only';
  /**
   * Called after each ingredient add/edit/remove with the new list. When
   * given, the change is persisted right away: the form takes over the list
   * the promise resolves to (server ids), and rolls back if it rejects.
   */
  onIngredientsCommit?: (next: IngredientOut[]) => Promise<IngredientOut[]>;
};

const EMPTY_INGREDIENT: IngredientOut = { id: '', name: '', quantity: 0, unit: '' };

const RecipeForm = forwardRef<RecipeFormHandle, Props>(function RecipeForm({
  initial,
  submitLabel = 'Save',
  onSubmit,
  onCanSaveChange,
  hideSubmitButton = false,
  selectIngredients,
  ingredientsReadOnly = false,
  mode = 'full',
  onIngredientsCommit,
}: Props, ref) {
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const { listTags } = useTagsApi();

  const [title, setTitle] = useState(initial?.title ?? '');
  const [description, setDescription] = useState(initial?.description ?? '');
  const [source, setSource] = useState(initial?.source ?? '');

  const [ingredients, setIngredients] = useState<IngredientOut[]>(
    initial?.ingredients && initial.ingredients.length
      ? initial.ingredients
      : [],
  );

  const [allTags, setAllTags] = useState<TagOut[] | null>(null);
  const initialTagIds: string[] =
    initial?.tag_ids ?? (initial?.tags ? initial.tags.map((t) => t.id) : []);
  const [selectedTagIds, setSelectedTagIds] = useState<string[]>(initialTagIds);

  const [saving, setSaving] = useState(false);

  // Modal state
  const [modalVisible, setModalVisible] = useState(false);
  const [editingIndex, setEditingIndex] = useState<number | null>(null);
  const [draft, setDraft] = useState<IngredientOut>(EMPTY_INGREDIENT);

  const isFull = mode === 'full';

  useEffect(() => {
    if (!isFull) return;

    let mounted = true;
    (async () => {
      try {
        const tags = await listTags();
        if (mounted) setAllTags(tags);
      } catch {
        if (mounted) setAllTags([]);
      }
    })();

    return () => {
      mounted = false;
    };
  }, [isFull]); // eslint-disable-line react-hooks/exhaustive-deps

  const canSave = useMemo(() => {
    if (isFull && !title.trim()) return false;
    return ingredients.every((i) => i.name.trim());
  }, [ingredients, isFull, title]);

  useEffect(() => {
    onCanSaveChange?.(canSave);
  }, [canSave, onCanSaveChange]);

  const openAdd = () => {
    setDraft(EMPTY_INGREDIENT);
    setEditingIndex(null);
    setModalVisible(true);
  };

  const openEdit = (index: number) => {
    setDraft(ingredients[index]);
    setEditingIndex(index);
    setModalVisible(true);
  };

  const commitIngredients = async (next: IngredientOut[]) => {
    const previous = ingredients;
    setIngredients(next);
    setModalVisible(false);
    if (!onIngredientsCommit) return;
    try {
      setIngredients(await onIngredientsCommit(next));
    } catch (e: any) {
      setIngredients(previous);
      Alert.alert('Error', e?.message ?? 'Could not save the ingredient.');
    }
  };

  const handleModalSave = () => {
    const next =
      editingIndex === null
        ? [...ingredients, draft]
        : ingredients.map((ing, i) => (i === editingIndex ? draft : ing));
    commitIngredients(next);
  };

  const handleModalDelete = () => {
    if (editingIndex === null) {
      setModalVisible(false);
      return;
    }
    commitIngredients(ingredients.filter((_, i) => i !== editingIndex));
  };

  const handleCategoryPress = () => {
    setModalVisible(false);
    navigation.navigate('CategoryPicker', {
      selectedId: draft.category_id ?? undefined,
      onSelect: (cat: CategoryOut) => {
        setDraft((prev) => ({ ...prev, category_id: cat.id, category: cat }));
        setModalVisible(true);
      },
    });
  };

  const toggleTag = (id: string) =>
    setSelectedTagIds((prev) =>
      prev.includes(id) ? prev.filter((t) => t !== id) : [...prev, id],
    );

  const handleSubmit = async () => {
    if (!onSubmit) return;

    if (!canSave) {
      Alert.alert(
        'Missing info',
        isFull
          ? 'Title and ingredient names are required.'
          : 'Ingredient names are required.',
      );
      return;
    }

    setSaving(true);
    try {
      const payload: RecipeIn = {
        title: title.trim(),
        description: description.trim(),
        source: source.trim() || undefined,
        ingredients: ingredients.map((i) => ({
          name: i.name.trim(),
          quantity: Number.isFinite(i.quantity) ? i.quantity : 0,
          unit: i.unit.trim(),
          note: i.note?.trim() || null,
          category_id: i.category_id ?? null,
        })),
        tag_ids: selectedTagIds,
      };
      await onSubmit(payload);
    } finally {
      setSaving(false);
    }
  };

  useImperativeHandle(ref, () => ({ submit: handleSubmit }));

  return (
    <View style={s.container}>
      {isFull && (
        <>
          <View style={{ gap: 8 }}>
            <Text style={s.label}>Title</Text>
            <TextInput
              style={s.input}
              value={title}
              onChangeText={setTitle}
              placeholder="e.g., Tomato Soup"
            />
          </View>

          <View style={{ gap: 8 }}>
            <Text style={s.label}>Description</Text>
            <TextInput
              style={[s.input, s.multilineInput]}
              value={description}
              onChangeText={setDescription}
              multiline
              submitBehavior="newline"
            />
          </View>

          <View style={{ gap: 8 }}>
            <Text style={s.label}>Source (URL, book, or both)</Text>
            <TextInput
              style={[s.input, s.multilineInput]}
              value={source}
              onChangeText={setSource}
              multiline
              submitBehavior="newline"
              placeholder={"Cookbook, p. 42\nhttps://…"}
            />
          </View>
        </>
      )}

      <View style={{ gap: 8 }}>
        <Text style={s.label}>Ingredients</Text>

        {ingredients.length === 0 && (
          <Text style={s.emptyIngredients}>No ingredients yet.</Text>
        )}

        {ingredients.map((item, index) => {
          const qtyUnit = [
            item.quantity > 0 ? String(item.quantity) : null,
            item.unit || null,
          ].filter(Boolean).join(' ');
          const categoryLabel = item.category
            ? `${item.category.icon ?? '📦'} ${item.category.name}`
            : null;
          const meta = [qtyUnit, categoryLabel].filter(Boolean).join('  •  ');

          return (
            <Pressable
              key={item.id || `row-${index}`}
              onPress={() => !ingredientsReadOnly && openEdit(index)}
              style={s.ingredientCard}
            >
              {selectIngredients && item.id ? (
                <Pressable
                  onPress={() => selectIngredients.onToggle(item.id!)}
                  style={[
                    s.checkbox,
                    selectIngredients.selectedIds.has(item.id) && s.checkboxOn,
                  ]}
                >
                  <Text style={s.checkboxText}>
                    {selectIngredients.selectedIds.has(item.id) ? '✓' : ''}
                  </Text>
                </Pressable>
              ) : null}

              <View style={s.ingredientCardContent}>
                <Text style={s.ingredientName}>{item.name}</Text>
                {!!meta && <Text style={s.ingredientMeta}>{meta}</Text>}
                {!!item.note && <Text style={s.ingredientNote}>{item.note}</Text>}
              </View>

              {!ingredientsReadOnly && <Text style={s.ingredientChevron}>›</Text>}
            </Pressable>
          );
        })}

        {!ingredientsReadOnly && (
          <Pressable onPress={openAdd} style={s.button}>
            <Text style={s.buttonText}>+ Add ingredient</Text>
          </Pressable>
        )}
      </View>

      {isFull && (
        <>
          <View style={{ gap: 8 }}>
            <Text style={s.label}>Tags</Text>

            {!allTags ? (
              <ActivityIndicator />
            ) : allTags.length === 0 ? (
              <Text style={{ color: colors.muted }}>
                No tags yet. Create some in the Tags screen.
              </Text>
            ) : (
              <View style={s.tagsWrap}>
                {allTags.map((tag) => {
                  const active = selectedTagIds.includes(tag.id);
                  return (
                    <Pressable
                      key={tag.id}
                      onPress={() => toggleTag(tag.id)}
                      style={[s.tag, active && s.tagActive]}
                    >
                      <Text style={[s.tagText, active && s.tagTextActive]}>
                        {tag.name}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            )}
          </View>

          {!hideSubmitButton && (
            <Pressable
              onPress={handleSubmit}
              disabled={!canSave || saving}
              style={[s.button, (!canSave || saving) && s.disabled]}
            >
              <Text style={s.buttonText}>
                {saving ? 'Saving…' : submitLabel}
              </Text>
            </Pressable>
          )}
        </>
      )}

      <IngredientModal
        visible={modalVisible}
        value={draft}
        onChange={setDraft}
        onSave={handleModalSave}
        onDelete={handleModalDelete}
        onClose={() => setModalVisible(false)}
        onCategoryPress={handleCategoryPress}
        isEditing={editingIndex !== null}
      />
    </View>
  );
});

export default RecipeForm;
