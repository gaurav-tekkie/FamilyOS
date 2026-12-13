import { Linking, Pressable, StyleSheet, Text, View } from 'react-native';

import { MaterialSymbol } from '@/components/stitch/MaterialSymbol';
import { stitchColors, stitchFontFamily } from '@/constants/stitch';
import type { EmergencyContact } from '@/lib/emergency/api';
import { singleName } from '@/lib/family/phonebook';

type EmergencyContactsProps = {
  contacts: EmergencyContact[];
  onAdd: () => void;
  onPickPhonebook: () => void;
  onEdit: (contact: EmergencyContact) => void;
  onRemove: (contact: EmergencyContact) => void;
  isFamilyMember: (contact: EmergencyContact) => boolean;
};

export function EmergencyContacts({ contacts, onAdd, onPickPhonebook, onEdit, onRemove, isFamilyMember }: EmergencyContactsProps) {
  return (
    <View style={styles.section}>
      <View style={styles.header}>
        <View style={styles.heading}>
          <MaterialSymbol ios="heart.text.square" android="emergency" size={22} color={stitchColors.secondary} />
          <Text style={styles.title}>Emergency Contacts</Text>
        </View>
        <View style={styles.headerActions}>
          <Text style={styles.count}>{contacts.length} saved</Text>
          <Pressable accessibilityRole="button" accessibilityLabel="Choose from phonebook" onPress={onPickPhonebook} style={styles.add}>
            <MaterialSymbol ios="person.crop.circle.badge.plus" android="person_add" size={14} color={stitchColors.onSecondaryFixedVariant} />
            <Text style={styles.addLabel}>Phonebook</Text>
          </Pressable>
          <Pressable accessibilityRole="button" onPress={onAdd} style={styles.add}>
            <MaterialSymbol ios="plus" android="add" size={14} color={stitchColors.onSecondaryFixedVariant} />
            <Text style={styles.addLabel}>Add</Text>
          </Pressable>
        </View>
      </View>
      <View style={styles.list}>
        {contacts.length === 0 ? <Text style={styles.meta}>Add a person the family can reach in an emergency.</Text> : null}
        {contacts.map((contact) => {
          const phone = contact.phone ?? '';
          return (
            <View key={contact.id} style={[styles.card, styles.cardPlain]}>
              <View style={styles.copy}>
                <View style={[styles.icon, { backgroundColor: stitchColors.surfaceContainer }]}>
                  <MaterialSymbol ios="phone.fill" android="call" size={22} color={stitchColors.onSurface} />
                </View>
                <Pressable accessibilityRole="button" onPress={() => onEdit(contact)} style={styles.text}>
                  <Text style={styles.name} numberOfLines={1}>
                    {singleName(contact.contactName ?? '') || 'Contact'}
                  </Text>
                  <Text style={styles.meta} numberOfLines={1}>
                    {[phone, contact.email].filter(Boolean).join(' • ') || 'No phone yet'}
                  </Text>
                </Pressable>
              </View>
              <View style={styles.actions}>
                {phone ? (
                  <Pressable
                    accessibilityLabel={`Call ${contact.contactName ?? 'contact'}`}
                    accessibilityRole="link"
                    onPress={() => {
                      Linking.openURL(`tel:${phone.replace(/[^\d+]/g, '')}`).catch(() => {});
                    }}
                    style={({ pressed }) => [styles.call, pressed && styles.pressed]}>
                    <MaterialSymbol ios="phone.fill" android="call" size={18} color={stitchColors.onTertiary} />
                  </Pressable>
                ) : null}
                {isFamilyMember(contact) ? (
                  <Pressable accessibilityLabel={`Remove ${contact.contactName ?? 'contact'} from emergency contacts`} accessibilityRole="button" onPress={() => onRemove(contact)} style={styles.removeButton}>
                    <Text style={styles.remove}>Remove</Text>
                  </Pressable>
                ) : (
                  <Pressable accessibilityLabel="Archive contact" accessibilityRole="button" onPress={() => onRemove(contact)} style={styles.directions}>
                    <MaterialSymbol ios="archivebox" android="archive" size={28} color={stitchColors.onSurfaceVariant} />
                  </Pressable>
                )}
              </View>
            </View>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  section: {
    gap: 8,
    paddingTop: 8,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: 8,
  },
  heading: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flexShrink: 1,
  },
  title: {
    fontFamily: stitchFontFamily,
    fontSize: 18,
    lineHeight: 24,
    letterSpacing: -0.09,
    fontWeight: '600',
    color: stitchColors.onSurface,
  },
  headerActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  count: {
    fontFamily: stitchFontFamily,
    fontSize: 11,
    lineHeight: 14,
    letterSpacing: 0.44,
    fontWeight: '700',
    color: stitchColors.onSurfaceVariant,
  },
  add: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 2,
    borderRadius: 999,
    backgroundColor: 'rgba(255, 218, 210, 0.4)',
  },
  addLabel: {
    fontFamily: stitchFontFamily,
    fontSize: 11,
    lineHeight: 14,
    letterSpacing: 0.44,
    fontWeight: '700',
    color: stitchColors.onSecondaryFixedVariant,
  },
  list: {
    gap: 8,
  },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    padding: 12,
    borderRadius: 12,
    backgroundColor: stitchColors.surfaceContainerLowest,
    borderWidth: 1,
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05,
    shadowRadius: 2,
    elevation: 1,
  },
  cardPlain: {
    borderColor: stitchColors.surfaceContainerHighest,
  },
  copy: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    minWidth: 0,
  },
  icon: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },
  text: {
    flex: 1,
    minWidth: 0,
  },
  name: {
    fontFamily: stitchFontFamily,
    fontSize: 16,
    lineHeight: 20,
    fontWeight: '600',
    color: stitchColors.onSurface,
  },
  meta: {
    marginTop: 2,
    fontFamily: stitchFontFamily,
    fontSize: 13,
    lineHeight: 18,
    color: stitchColors.onSurfaceVariant,
  },
  remove: {
    fontFamily: stitchFontFamily,
    fontSize: 12,
    lineHeight: 16,
    fontWeight: '700',
    color: stitchColors.secondary,
  },
  actions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 20,
    marginLeft: 16,
  },
  removeButton: {
    paddingVertical: 8,
    paddingHorizontal: 4,
  },
  directions: {
    width: 48,
    height: 48,
    borderRadius: 24,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: stitchColors.surfaceContainerLow,
  },
  call: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: stitchColors.onTertiaryContainer,
  },
  pressed: {
    transform: [{ scale: 0.95 }],
  },
});
