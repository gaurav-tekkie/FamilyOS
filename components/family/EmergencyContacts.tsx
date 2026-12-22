import { Linking, Pressable, StyleSheet, Text, View } from 'react-native';

import { MaterialSymbol } from '@/components/stitch/MaterialSymbol';
import { stitchFontFamily } from '@/constants/stitch';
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
          <MaterialSymbol ios="heart.text.square" android="emergency" size={20} color="#C45C26" />
          <Text style={styles.title}>Emergency Contacts</Text>
        </View>
        <View style={styles.headerActions}>
          <Text style={styles.count}>{contacts.length} Saved</Text>
          <Pressable accessibilityRole="button" accessibilityLabel="Choose from phonebook" onPress={onPickPhonebook} style={styles.add}>
            <MaterialSymbol ios="book" android="contacts" size={14} color="#C45C26" />
            <Text style={styles.addLabel}>Phonebook</Text>
          </Pressable>
          <Pressable accessibilityRole="button" onPress={onAdd} style={styles.add}>
            <MaterialSymbol ios="plus" android="add" size={14} color="#C45C26" />
            <Text style={styles.addLabel}>Add</Text>
          </Pressable>
        </View>
      </View>
      <View style={styles.list}>
        {contacts.length === 0 ? <Text style={styles.meta}>Add a person the family can reach in an emergency.</Text> : null}
        {contacts.map((contact) => {
          const phone = contact.phone ?? '';
          return (
            <View key={contact.id} style={styles.card}>
              <View style={styles.copy}>
                <View style={styles.icon}>
                  <MaterialSymbol ios="phone.fill" android="call" size={20} color="#0B4D47" />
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
                    <MaterialSymbol ios="phone.fill" android="call" size={18} color="#FFFFFF" />
                  </Pressable>
                ) : null}
                {isFamilyMember(contact) ? (
                  <Pressable accessibilityLabel={`Remove ${contact.contactName ?? 'contact'} from emergency contacts`} accessibilityRole="button" onPress={() => onRemove(contact)} style={styles.removeButton}>
                    <Text style={styles.remove}>Remove</Text>
                  </Pressable>
                ) : (
                  <Pressable accessibilityLabel="Archive contact" accessibilityRole="button" onPress={() => onRemove(contact)} style={styles.archive}>
                    <MaterialSymbol ios="archivebox" android="archive" size={20} color="#8A8B86" />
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
    gap: 10,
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
    fontSize: 20,
    lineHeight: 26,
    fontWeight: '700',
    color: '#1B1C1A',
  },
  headerActions: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 8,
  },
  count: {
    fontFamily: stitchFontFamily,
    fontSize: 12,
    lineHeight: 16,
    fontWeight: '700',
    color: '#3D4F4B',
  },
  add: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 999,
    backgroundColor: '#FDE8DC',
  },
  addLabel: {
    fontFamily: stitchFontFamily,
    fontSize: 12,
    lineHeight: 16,
    fontWeight: '700',
    color: '#C45C26',
  },
  list: {
    gap: 10,
  },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    padding: 14,
    borderRadius: 16,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E7E2D8',
  },
  copy: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    minWidth: 0,
  },
  icon: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#E5F3F0',
  },
  text: {
    flex: 1,
    minWidth: 0,
  },
  name: {
    fontFamily: stitchFontFamily,
    fontSize: 16,
    lineHeight: 20,
    fontWeight: '700',
    color: '#1B1C1A',
  },
  meta: {
    marginTop: 2,
    fontFamily: stitchFontFamily,
    fontSize: 13,
    lineHeight: 18,
    color: '#5C534C',
  },
  remove: {
    fontFamily: stitchFontFamily,
    fontSize: 12,
    lineHeight: 16,
    fontWeight: '700',
    color: '#C45C26',
  },
  actions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  removeButton: {
    paddingVertical: 8,
    paddingHorizontal: 4,
  },
  archive: {
    width: 40,
    height: 40,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#F5F3EF',
  },
  call: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#1F7A6B',
  },
  pressed: {
    opacity: 0.92,
  },
});
