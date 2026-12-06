package com.mediqueue.entity.enums;

import jakarta.persistence.AttributeConverter;
import jakarta.persistence.Converter;

@Converter
public class BloodGroupConverter implements AttributeConverter<BloodGroup, String> {

    @Override
    public String convertToDatabaseColumn(BloodGroup attribute) {
        return attribute == null ? null : attribute.getCode();
    }

    @Override
    public BloodGroup convertToEntityAttribute(String dbData) {
        return BloodGroup.fromCode(dbData);
    }
}
