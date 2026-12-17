import { describe, expect, it } from 'vitest';
import { classLabel, initialClassId } from './defaultClass';

const courses = [
  {
    id: 'course-1',
    name: '1º Primaria',
    classes: [
      { id: 'class-a', name: 'A' },
      { id: 'class-b', name: 'B' },
    ],
  },
  { id: 'course-2', name: '2º Primaria', classes: [{ id: 'class-c', name: 'A' }] },
];

describe('initialClassId', () => {
  it('returns the default class when it is among the loaded classes', () => {
    expect(initialClassId(courses, 'class-b')).toBe('class-b');
    expect(initialClassId(courses, 'class-c')).toBe('class-c');
  });

  it('returns an empty value when the class is not loaded, for example because it was deleted', () => {
    expect(initialClassId(courses, 'class-gone')).toBe('');
  });

  it('returns an empty value without a default class or without courses', () => {
    expect(initialClassId(courses, null)).toBe('');
    expect(initialClassId([], 'class-a')).toBe('');
  });
});

describe('classLabel', () => {
  it('joins the course and the class with a middle dot, as in the report', () => {
    expect(classLabel({ name: 'A', courseName: '1º Primaria' })).toBe('1º Primaria · A');
  });
});
